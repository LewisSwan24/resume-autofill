// Adapters for overseas ATS whose application pages are public: Personio, BambooHR, Jobvite, JazzHR, Oracle.
import { afterEach, describe, expect, it } from 'vitest';
import { ADAPTERS } from '../../../src/adapters';
import { resolveAdapter } from '../../../src/adapters/resolve';
import { scanDocument } from '../../../src/engine/scan';

afterEach(() => {
  document.body.replaceChildren();
});

const at = (href: string) => resolveAdapter(document, ADAPTERS, href)?.id ?? null;

describe('Personio', () => {
  it('is known by its job pages on either domain', () => {
    expect(at('https://acme.jobs.personio.de/job/123456/apply?language=en')).toBe('personio');
    expect(at('https://acme-gmbh.jobs.personio.com/job/123456?display=en#apply')).toBe('personio');
  });

  it('is known by its form on a company domain of its own', () => {
    document.body.innerHTML = `<form><div role="group"><button type="button">Add file</button>
      <input id="doc-input-cv" type="file" name="documents.cv"></div></form>`;
    expect(at('https://careers.example.com/job/123456/apply')).toBe('personio');
  });

  it('is not taken for a page that only mentions it', () => {
    expect(at('https://example.com/blog/personio.jobs.personio.de')).toBeNull();
    document.body.innerHTML = '<form><input type="file" name="documents"></form>';
    expect(at('https://careers.example.com/apply')).toBeNull();
  });

  it('reads the Remove button of a file it lists as the file it holds', () => {
    const personio = ADAPTERS.find((a) => a.id === 'personio');
    expect(personio?.heldFile).toEqual({ selector: 'button[aria-label^="Remove "]', attribute: 'aria-label', prefix: 'Remove ' });
  });
});

describe('BambooHR', () => {
  // The form as BambooHR's own components draw it, cut down: a text box, a select of its own (a button that opens
  // a listbox, beside a hidden stand-in select holding only the choice), and the resume box under a line of text.
  const textField = (id: string, name: string, label: string) =>
    `<div data-fabric-component="TextField InputWrapper"><div><label for="${id}">${label}</label></div>
      <div><input id="${id}" name="${name}" type="text"></div></div>`;
  const selectField = (n: number, name: string, label: string, shown: string) =>
    `<div data-fabric-component="SelectField InputWrapper"><div><label for="fab-select${n}">${label}<span aria-hidden="true"> *</span></label></div>
      <div><div data-fabric-component="Select"><div><button type="button" aria-haspopup="listbox" aria-expanded="false"
        aria-label="${label} ${shown}"><div>${shown}</div></button></div>
      <select aria-hidden="true" id="fab-select${n}" name="${name}" tabindex="-1"><option value="1"></option></select></div></div></div>`;
  const FORM = `<form>
    ${textField('firstName', 'firstName', 'First Name')}
    ${textField('FabricTextField-64', 'streetAddress.value', 'Address')}
    ${textField('FabricTextField-65', 'city.value', 'City')}
    ${selectField(66, 'state.value', 'State', '–Select–')}
    ${selectField(68, 'countryId.value', 'Country', 'United States')}
    <div data-fabric-component="Flex"><p data-fabric-component="BodyText">Resume*</p>
      <div data-fabric-component="FileUpload"><div data-fabric-component="FileUploadInput">
        <button type="button">Choose File*</button><input aria-label="file-input" type="file"></div>
      <input name="resumeFileId" type="hidden" value=""></div></div>
  </form>`;

  const classified = () => {
    const scan = scanDocument(document);
    return (selector: string) => {
      const el = document.querySelector(selector);
      const i = scan.contexts.findIndex((c) => c.control.el === el);
      return i < 0 ? null : { fieldKey: scan.classifications[i]!.fieldKey, label: scan.contexts[i]!.evidence[0]?.text };
    };
  };

  it('is known by its careers pages, and by its own components on a page of its own', () => {
    expect(at('https://acme.bamboohr.com/careers/30')).toBe('bamboohr');
    document.body.innerHTML = FORM;
    expect(at('https://careers.example.com/jobs/30')).toBe('bamboohr');
  });

  it("names its own selects by their field's title, not with the choice they show", () => {
    document.body.innerHTML = FORM;
    const at = classified();
    expect(at('[data-fabric-component="Select"]:has(#fab-select68) button')).toMatchObject({
      fieldKey: 'contact.addressCountry',
    });
    expect(at('[data-fabric-component="Select"]:has(#fab-select66) button')).toMatchObject({ fieldKey: 'contact.addressProvince' });
  });

  it('leaves the hidden stand-in selects out', () => {
    document.body.innerHTML = FORM;
    const at = classified();
    expect(at('#fab-select66')).toBeNull();
    expect(at('#fab-select68')).toBeNull();
  });

  it('reads the resume box by the line above it, and the address line as the street', () => {
    document.body.innerHTML = FORM;
    const at = classified();
    expect(at('input[type="file"]')).toMatchObject({ fieldKey: 'attachments.resume' });
    expect(at('input[name="streetAddress.value"]')).toMatchObject({ fieldKey: 'contact.addressStreet' });
    expect(at('input[name="city.value"]')).toMatchObject({ fieldKey: 'contact.addressCity' });
  });
});

describe('JazzHR', () => {
  // The form as JazzHR serves it, cut down: one "Address" label over four boxes, the last three named only by
  // their placeholders, and the resume box behind an "Attach resume" link.
  const box = (key: string, placeholder: string) =>
    `<input type="text" id="resumator-${key}-value" name="resumator-${key}-value" class="form-control" placeholder="${placeholder}">`;
  const FORM = `<form id="form_submit_new_resume" method="POST">
    <div class="form-group"><label for="resumator-firstname-value">First Name<i class="asterisk">*</i></label>
      <input type="text" id="resumator-firstname-value" name="resumator-firstname-value" class="form-control"></div>
    <div class="form-group" id="resumator-address"><label for="resumator-address-value">Address</label>
      <div class="resumator-input">${box('address', 'Address')}
        <div class="row"><div class="col">${box('city', 'City')}</div><div class="col">${box('state', 'State/Province')}</div>
        <div class="col">${box('postal', 'Postal')}</div></div></div></div>
    <div id="resumator-resume" class="form-group"><label for="resumator-resume-value">Resume<i class="asterisk">*</i></label>
      <div class="resumator-input"><input type="file" id="resumator-resume-value" name="resumator-resume-value"></div></div>
  </form>`;

  const classified = () => {
    const scan = scanDocument(document);
    return (selector: string) => {
      const el = document.querySelector(selector);
      const i = scan.contexts.findIndex((c) => c.control.el === el);
      return i < 0 ? null : scan.classifications[i]!.fieldKey;
    };
  };

  it('is known by its apply pages, and by its form on a company domain of its own', () => {
    expect(at('https://acme.applytojob.com/apply/AbC123xYz/Junior-Analyst')).toBe('jazzhr');
    document.body.innerHTML = FORM;
    expect(at('https://careers.example.com/jobs/junior-analyst')).toBe('jazzhr');
  });

  it('is not taken for a page that only mentions it', () => {
    expect(at('https://example.com/blog/applytojob.com/apply')).toBeNull();
    document.body.innerHTML = '<form><input type="text" id="firstname" name="firstname"></form>';
    expect(at('https://careers.example.com/apply')).toBeNull();
  });

  it('reads the four boxes under "Address" as street, city, state and postcode', () => {
    document.body.innerHTML = FORM;
    const key = classified();
    expect(key('#resumator-address-value')).toBe('contact.addressStreet');
    expect(key('#resumator-city-value')).toBe('contact.addressCity');
    expect(key('#resumator-state-value')).toBe('contact.addressProvince');
    expect(key('#resumator-postal-value')).toBe('contact.postcode');
  });

  it('reads the resume box by its label', () => {
    document.body.innerHTML = FORM;
    expect(classified()('#resumator-resume-value')).toBe('attachments.resume');
  });
});

describe('Jobvite', () => {
  // The form as Jobvite draws it, cut down: plain labelled boxes, an "Add Resume" button that opens a menu, and the
  // menu itself at the end of the page, closed, holding the file box and a box to paste the resume into instead.
  const menu = (n: number, what: string) => `<div class="jv-add-attachment ng-hide" style="display:none" aria-hidden="true" role="dialog">
      <div class="jv-add-attachment-item"><label jv-file-input="" for="file-input-${n}"><span role="button">File</span></label>
        <input id="file-input-${n}" type="file" style="position:absolute;width:1px;height:1px;clip:rect(0,0,0,0)"></div>
      <form class="jv-form" ng-submit="savePasteField()"><label for="jv-paste-resume-textarea${n}">Type or paste your ${what} here</label>
        <textarea id="jv-paste-resume-textarea${n}" placeholder="Type or paste your ${what} here"></textarea></form></div>`;
  const PAGE = `<form name="scopeData.applyForm" novalidate>
      <h3 id="jv-resume-header">Add Resume*</h3>
      <button jv-add-attachment="{ social: true }" attachment-label="Resume" class="jv-button" type="button" aria-haspopup="true"
        aria-labelledby="jv-resume-header" aria-expanded="false" aria-required="true"> Select <i class="icon icon-arrow-down"></i></button>
      <label for="jv-field-a1">First Name*</label><input id="jv-field-a1" name="input-a1" type="text">
      <button jv-add-attachment="" attachment-label="Cover Letter" class="jv-button" type="button" aria-haspopup="true" aria-expanded="false"
        aria-label="Add Cover Letter"> Add Cover Letter </button>
      <button type="submit" aria-label="Send Application">Send Application</button>
    </form>${menu(0, 'Resume')}${menu(1, 'Cover Letter')}`;

  const classified = () => {
    const scan = scanDocument(document);
    return (selector: string) => {
      const el = document.querySelector(selector);
      const i = scan.contexts.findIndex((c) => c.control.el === el);
      return i < 0 ? null : scan.classifications[i]!.fieldKey;
    };
  };

  it('is known by its apply pages, and by its form on a company domain of its own', () => {
    expect(at('https://jobs.jobvite.com/acme/job/oAbC123/apply')).toBe('jobvite');
    document.body.innerHTML = PAGE;
    expect(at('https://careers.example.com/jobs/apply')).toBe('jobvite');
  });

  it('is not taken for a page that only mentions it', () => {
    expect(at('https://example.com/blog/jobs.jobvite.com/acme/job/x')).toBeNull();
    document.body.innerHTML = '<form name="applyForm"><input type="text" name="first"></form>';
    expect(at('https://careers.example.com/apply')).toBeNull();
  });

  it('reads the file boxes in the closed menus as the resume and the cover letter', () => {
    document.body.innerHTML = PAGE;
    const key = classified();
    expect(key('#file-input-0')).toBe('attachments.resume');
    expect(key('#file-input-1')).toBe('attachments.coverLetter');
  });

  it('leaves the buttons that open those menus out', () => {
    document.body.innerHTML = PAGE;
    const scanned = scanDocument(document).contexts.map((c) => c.control.el);
    expect(scanned).not.toContain(document.querySelector('button[attachment-label="Resume"]'));
    expect(scanned).not.toContain(document.querySelector('button[attachment-label="Cover Letter"]'));
  });
});

describe('Oracle Recruiting', () => {
  // The first step as Oracle draws it, cut down: the phone row's label points at the country-code picker, and the
  // number box beside it is named only by aria-label.
  const PAGE = `<form class="apply-flow__content apply-flow__content-form"><apply-flow-section id="section-1" aria-hidden="false">
      <label for="lastName-21">Last Name</label><input id="lastName-21" name="lastName" class="input-row__control">
      <label class="input-row__label" for="country-codes-dropdownphoneNumber">Phone Number</label>
      <div class="phone-row"><input autocomplete="none" name="phoneNumber" id="country-codes-dropdownphoneNumber" type="text" role="combobox"
          aria-haspopup="grid" aria-controls="country-codes-dropdownphoneNumber-listbox" aria-expanded="false" class="cx-select-input" value="+1">
        <input type="tel" class="input-row__control phone-row__input" aria-label="Phone Number"></div>
    </apply-flow-section></form>`;

  const classified = () => {
    const scan = scanDocument(document);
    return (selector: string) => {
      const el = document.querySelector(selector);
      const i = scan.contexts.findIndex((c) => c.control.el === el);
      return i < 0 ? null : scan.classifications[i]!.fieldKey;
    };
  };

  it('is known by its candidate pages, and by its form on a domain of its own', () => {
    expect(at('https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/1/apply/section/1')).toBe('oracle');
    document.body.innerHTML = PAGE;
    expect(at('https://careers.example.com/apply/section/1')).toBe('oracle');
  });

  it('is not taken for a page that only mentions it', () => {
    expect(at('https://example.com/blog/oraclecloud.com/hcmUI/CandidateExperience')).toBeNull();
    document.body.innerHTML = '<form class="apply"><input name="lastName"></form>';
    expect(at('https://careers.example.com/apply')).toBeNull();
  });

  it('reads the picker under the phone label as the country code, and the box beside it as the number', () => {
    document.body.innerHTML = PAGE;
    const key = classified();
    expect(key('#country-codes-dropdownphoneNumber')).toBe('contact.phoneCountryCode');
    expect(key('input.phone-row__input')).toBe('contact.phone');
  });
});
