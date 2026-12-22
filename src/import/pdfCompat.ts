// pdf.js calls Promise.withResolvers, which came with Chrome 119; its legacy build does not bring it. The extension
// promises Chrome 114 and a phone's WebView can be older still, so it is added where it is missing: here for the page,
// and in front of the worker (scripts/pdfWorker.ts copies this file there, so it stays plain JavaScript: no types).
if (!('withResolvers' in Promise)) {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value() {
      const made = Object.create(null);
      made.promise = new this(function () {
        [made.resolve, made.reject] = arguments;
      });
      return made;
    },
  });
}
