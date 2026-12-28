/**
 * What the elements of HTML are to the editor. An element that is not here is
 * inline. The reasons are in docs/design/block-rules.md.
 */
const words = (names: string) => names.split(' ');

/** They hold a line of text. Enter splits them. */
const PARAGRAPHS = words('DIV H1 H2 H3 H4 H5 H6 LI LISTING P PLAINTEXT PRE');

/** They hold paragraphs, and formatBlock turns them into another block. */
const SECTIONS = words('ADDRESS ARTICLE ASIDE CENTER DIALOG FOOTER HEADER HGROUP MAIN NAV SEARCH SECTION');

/** They hold paragraphs too, but have a role that would be lost with them. */
const PARTS = words('CAPTION DD DETAILS DT FIELDSET FIGCAPTION FIGURE FORM LEGEND SUMMARY');

/** They hold only certain elements, so neither text nor paragraphs. */
const STRUCTURES = words('COLGROUP DIR DL MENU OL TABLE TBODY TFOOT THEAD TR UL');

const BLOCKS = new Set([...PARAGRAPHS, ...SECTIONS, ...PARTS, ...STRUCTURES, ...words('BLOCKQUOTE COL HR TD TH')]);

// Any name that starts like that was a paragraph before there was a list. Custom
// elements such as <product-card> still are, but not these.
const PARAGRAPH_PREFIX = /^(?:DIV|P|LI|H[1-7])/;
const NO_PARAGRAPHS = words('LINK PARAM PICTURE PROGRESS');

/** Of those, the ones that are drawn like an image, so no caret goes into them. */
const PICTURES = words('PICTURE PROGRESS');

export const BLOCK_SELECTOR = Array.from(BLOCKS).join(',').toLowerCase();
export const STRUCTURE_SELECTOR = STRUCTURES.join(',').toLowerCase();

type MaybeNode = Node | null | undefined;

/** The name of an element of HTML, or '' for others such as the <path> of an <svg>. */
function nameOf(node: MaybeNode): string {
  const isForeign = node && /(?:svg|MathML)$/.test((node as Element).namespaceURI || '');
  return node && !isForeign ? node.nodeName.toUpperCase() : '';
}

/** @param name - in upper case */
export function isParagraphName(name: string): boolean {
  return PARAGRAPH_PREFIX.test(name) && !NO_PARAGRAPHS.includes(name);
}

export function isParagraphElement(node: MaybeNode): boolean {
  return isParagraphName(nameOf(node));
}

export function isBlockElement(node: MaybeNode): boolean {
  return BLOCKS.has(nameOf(node));
}

export function isPicture(node: MaybeNode): boolean {
  return PICTURES.includes(nameOf(node));
}

/** Whether it holds only certain elements, such as a <tr> or a <ul>. */
export function isStructure(node: MaybeNode): boolean {
  return STRUCTURES.includes(nameOf(node));
}

/** Whether another block goes into the element instead of replacing it. */
export function isPart(node: MaybeNode): boolean {
  return PARTS.includes(nameOf(node));
}

/** Whether it groups paragraphs, like a <section> or a <figure>. A <div> is a paragraph itself. */
export function isSection(node: MaybeNode): boolean {
  return SECTIONS.includes(nameOf(node)) || isPart(node);
}
