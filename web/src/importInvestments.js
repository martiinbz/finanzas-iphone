import { unzipSync, strFromU8 } from 'fflate';
import { fromOriginal } from './investments';
export async function readOriginal(file) {
  if (file.size > 5000000) throw Error('El archivo supera 5 MB.');
  let bytes = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(f.name)) return false;
      bytes += f.originalSize;
      return bytes < 15000000;
    },
  });
  const xml = (name) =>
    new DOMParser().parseFromString(strFromU8(files['xl/' + name + '.xml']), 'application/xml');
  const strings = files['xl/sharedStrings.xml']
    ? [...xml('sharedStrings').querySelectorAll('si')].map((e) => e.textContent)
    : [];
  const cells = {};
  for (const c of xml('worksheets/sheet1').querySelectorAll('c')) {
    const v = c.querySelector('v')?.textContent ?? c.querySelector('is')?.textContent;
    if (v) cells[c.getAttribute('r')] = c.getAttribute('t') === 's' ? strings[+v] : v;
  }
  return fromOriginal(cells);
}
