// The photo in its cell: the picture as a part of the file, a line in the list of what the document uses, and the markup
// that shows it at the size of a passport photo.
import { W, isW, kid, wAttr } from './paragraph';
import { makePart, textOf, type ZipPart } from './zip';

export interface FormPhoto {
  bytes: Uint8Array;
  width: number;
  height: number;
}

const RELS = 'word/_rels/document.xml.rels';
const TYPES = '[Content_Types].xml';
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT_TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';
const IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const TARGET = 'media/raf-photo.jpeg';
/** One twentieth of a point, and one centimetre, in the units a picture is measured in. */
const TWIP = 635;
const CM = 360_000;

const parse = (text: string): Document => new DOMParser().parseFromString(text, 'application/xml');
const write = (doc: Document): string => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${new XMLSerializer().serializeToString(doc).replace(/^\s*<\?xml[^>]*\?>/, '')}`;

/** As wide as the cell lets it, up to a two-inch photo. */
function sizeIn(cell: Element, photo: FormPhoto): [number, number] {
  const width = kid(kid(cell, 'tcPr') ?? cell, 'tcW');
  const room = wAttr(width, 'type') === 'dxa' ? Number(wAttr(width, 'w')) * TWIP - 0.4 * CM : 0;
  const cx = Math.round(Math.min(room > CM ? room : 2.5 * CM, 3.3 * CM));
  return [cx, Math.round((cx * photo.height) / photo.width)];
}

/** Puts the photo in its cell, in place of the words that ask for it. Gives the parts of the file that changed. */
export async function putPhoto(parts: readonly ZipPart[], cell: Element, photo: FormPhoto): Promise<ZipPart[]> {
  const rels = parts.find((p) => p.name === RELS);
  const list = parse(rels ? await textOf(rels) : `<Relationships xmlns="${RELATIONSHIPS}"/>`);
  const used = new Set([...list.documentElement.children].map((r) => r.getAttribute('Id')));
  let n = 1;
  while (used.has(`rafPhoto${n}`)) n += 1;
  const id = `rafPhoto${n}`;
  const rel = list.createElementNS(RELATIONSHIPS, 'Relationship');
  rel.setAttribute('Id', id);
  rel.setAttribute('Type', IMAGE);
  rel.setAttribute('Target', TARGET);
  list.documentElement.append(rel);

  const types = parse(await textOf(parts.find((p) => p.name === TYPES)!));
  if (![...types.documentElement.children].some((t) => t.localName === 'Default' && t.getAttribute('Extension')?.toLowerCase() === 'jpeg')) {
    const type = types.createElementNS(CONTENT_TYPES, 'Default');
    type.setAttribute('Extension', 'jpeg');
    type.setAttribute('ContentType', 'image/jpeg');
    types.documentElement.prepend(type);
  }

  const doc = cell.ownerDocument;
  const [cx, cy] = sizeIn(cell, photo);
  const picture = parse(
    `<w:p xmlns:w="${W}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>` +
      `<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="9001" name="Photo"/>` +
      `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
      `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="9001" name="Photo"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
  );
  // A cell has to end in a paragraph, and this one is it.
  for (const old of [...cell.children]) if (!isW(old, 'tcPr')) old.remove();
  cell.append(doc.importNode(picture.documentElement, true));

  return [await makePart(RELS, write(list)), await makePart(TYPES, write(types)), await makePart(`word/${TARGET}`, photo.bytes)];
}
