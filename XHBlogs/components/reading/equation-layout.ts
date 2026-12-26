// KaTeX splits display math into .base spans after relations and binary
// operators. Keep bases inside a matching pair of delimiters on one line.
function groupTerms(row:HTMLElement) {
  let depth = 0;
  let pending:Element[] = [];
  const finish = () => {
    if (pending.length > 1) {
      const term = document.createElement('span');
      term.className = 'equation-term';
      pending[0].before(term);
      term.append(...pending);
    }
    pending = [];
  };
  for (const base of Array.from(row.children)) {
    if (!base.classList.contains('base')) { finish(); continue }
    pending.push(base);
    for (const node of Array.from(base.children)) {
      if (node.classList.contains('mopen')) depth++;
      if (node.classList.contains('mclose')) depth = Math.max(0, depth-1);
    }
    // In P[ξ(t₁) ≤ x₁, ξ(t₂) ≤ x₂] KaTeX may classify the delimiters
    // as ordinary symbols. Do not leave the inequality at the end of a line.
    const relation = base.querySelector(':scope > .mrel');
    if (!depth && (!relation || /^(=|≈|≡|≔|⇒|⇔)$/.test(relation.textContent || ''))) finish();
  }
  finish();
}

export function layoutEquations(content:HTMLElement) {
  const rows = content.querySelectorAll<HTMLElement>('.katex-display > .katex > .katex-html');
  type Layout = {block:HTMLElement; room:number; scale:number; terms:Map<Element,number>};
  const pending = new Set<Layout>();
  const owners = new WeakMap<Element,Layout>();
  let frame = 0;
  // Use the widest unbreakable term, not the full expression. Keep the
  // requested size for normal lines. Oversized matrices can scroll locally.
  function fit() {
    frame = 0;
    for (const layout of pending) {
      const {block, room, terms} = layout;
      if (!room || !terms.size) continue;
      const widest = Math.max(...terms.values());
      if (!widest) continue;
      // Leave a little space for glyph overhang and font rounding.
      const ratio = (room - 6) / widest;
      const scale = ratio >= 1 ? 1 : Math.max(.89, Math.floor(ratio*100)/100);
      if (Math.abs(layout.scale-scale) > .015 || (layout.scale > scale && layout.scale*widest > room-2)) {
        layout.scale = scale;
        block.style.setProperty('--equation-fit', String(scale));
      }
      block.toggleAttribute('data-wide', widest*layout.scale > room+1);
    }
    pending.clear();
  }
  // Observer sizes avoid forcing layout of the offscreen, lazy-rendered math.
  const observer = new ResizeObserver(entries => {
    for (const entry of entries) {
      const layout = owners.get(entry.target);
      if (!layout || !entry.contentRect.width) continue;
      if (entry.target === layout.block) layout.room = entry.contentRect.width;
      else layout.terms.set(entry.target, entry.contentRect.width/layout.scale);
      pending.add(layout);
    }
    if (pending.size && !frame) frame = requestAnimationFrame(fit);
  });
  for (const row of rows) {
    groupTerms(row);
    const block = row.closest<HTMLElement>('.katex-display')!;
    const layout:Layout = {block, room:0, scale:Number(block.style.getPropertyValue('--equation-fit'))||1, terms:new Map()};
    for (const el of [block,...Array.from(row.children)]) {
      owners.set(el, layout);
      observer.observe(el);
    }
  }
  return () => { observer.disconnect(); cancelAnimationFrame(frame); pending.clear() };
}
