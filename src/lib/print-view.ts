/** Preserve the current layout and theme instead of rebuilding the page at print breakpoints. */
export async function buildPrintDocument(
  source: HTMLElement
): Promise<Document> {
  await document.fonts.ready;
  window.dispatchEvent(new Event('beforeprint'));
  const target = document.implementation.createHTMLDocument(document.title);
  const base = target.createElement('base');
  base.href = location.href;
  target.head.append(base);
  document.head
    .querySelectorAll('style,link[rel="stylesheet"]')
    .forEach((style) => target.head.append(style.cloneNode(true)));
  const root = source.cloneNode(true) as HTMLElement;
  copyAppearance(source, root);
  const width = Math.ceil(source.getBoundingClientRect().width);
  root.setAttribute('data-pdf-snapshot', '');
  for (const [property, value] of Object.entries({
    width: `${width}px`,
    height: 'auto',
    blockSize: 'auto',
    maxWidth: 'none',
    margin: '0',
    transform: 'none',
    opacity: '1',
    overflow: 'visible',
    paddingBottom: '0',
  }))
    root.style.setProperty(
      property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
      value,
      'important'
    );
  target.body.append(root);
  const paperWidth = width <= 800 ? 793.7 : 1587.4;
  const scale = Math.min(1, (paperWidth - 60.5) / width);
  const style = target.createElement('style');
  style.textContent = `@page { size: ${width <= 800 ? 'A4 portrait' : 'A3 landscape'}; margin: 8mm; }
    html, body { margin: 0 !important; padding: 0 !important; background: ${getComputedStyle(document.body).backgroundColor} !important; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; animation: none !important; transition: none !important; }
    [data-pdf-snapshot] { zoom: ${scale}; }
    thead { display: table-header-group; } tr, img, canvas { break-inside: avoid; }
    a { text-decoration: none; }
  `;
  target.head.append(style);
  return target;
}

function copyAppearance(source: Element, clone: Element): boolean {
  if (
    source.matches(
      '[data-print-exclude], script, iframe, object, embed, input[type="file"]'
    )
  ) {
    clone.remove();
    return false;
  }
  const computed = getComputedStyle(source);
  if (computed.display === 'none') {
    clone.remove();
    return false;
  }
  const originalChildren = [...source.children],
    copiedChildren = [...clone.children];
  let expanded = false;
  originalChildren.forEach((child, i) => {
    if (copiedChildren[i])
      expanded = copyAppearance(child, copiedChildren[i]) || expanded;
  });
  const styled = clone as HTMLElement | SVGElement;
  for (const property of computed) {
    if (
      property.startsWith('--') ||
      /^(animation|transition|cursor|caret)/.test(property) ||
      // Freeze physical dimensions once; logical aliases can otherwise override
      // the expanded height/overflow and clip later page fragments.
      /^(?:min-|max-)?(?:block-size|inline-size)$|^(?:margin|padding|border|inset|overflow)-(?:block|inline)/.test(
        property
      )
    )
      continue;
    styled.style.setProperty(
      property,
      computed.getPropertyValue(property),
      'important'
    );
  }
  for (const property of ['transform', 'translate', 'scale', 'rotate'])
    styled.style.setProperty(property, 'none', 'important');
  styled.style.setProperty('opacity', '1', 'important');
  if (['fixed', 'sticky'].includes(computed.position)) {
    styled.style.setProperty('position', 'static', 'important');
    styled.style.setProperty('inset', 'auto', 'important');
  }
  if (source instanceof HTMLInputElement) {
    (clone as HTMLInputElement).setAttribute(
      'value',
      source.type === 'password' ? '' : source.value
    );
    if (source.checked) clone.setAttribute('checked', '');
    else clone.removeAttribute('checked');
  }
  if (source instanceof HTMLTextAreaElement) clone.textContent = source.value;
  if (source instanceof HTMLSelectElement)
    [...clone.querySelectorAll('option')].forEach((option, i) =>
      option.toggleAttribute('selected', source.options[i].selected)
    );
  if (source instanceof HTMLCanvasElement) {
    const image = document.createElement('img');
    image.dataset.chartImage = '';
    image.src = source.toDataURL('image/png');
    image.alt = source.getAttribute('aria-label') ?? 'Biểu đồ';
    image.style.cssText = styled.style.cssText;
    image.style.setProperty('break-inside', 'avoid', 'important');
    clone.replaceWith(image);
    return false;
  }
  if (source.matches('tr, img'))
    styled.style.setProperty('break-inside', 'avoid', 'important');
  if (
    source instanceof HTMLElement &&
    (expanded ||
      (/auto|scroll|hidden/.test(computed.overflowY) &&
        source.scrollHeight > source.clientHeight + 1))
  ) {
    // Expand clipped lists for paper, retaining the screen's column widths and typography.
    for (const [property, value] of Object.entries({
      height: 'auto',
      'block-size': 'auto',
      'max-height': 'none',
      'max-block-size': 'none',
      overflow: 'visible',
      'overflow-y': 'visible',
      'grid-template-rows': 'auto',
      'flex-basis': 'auto',
      'flex-shrink': '0',
    }))
      styled.style.setProperty(property, value, 'important');
    if (computed.display === 'flex' && computed.flexDirection === 'column')
      styled.style.setProperty('display', 'block', 'important');
    expanded = true;
  }
  return expanded;
}

export async function printCurrentView(source: HTMLElement) {
  const previousFocus = document.activeElement as HTMLElement | null;
  const snapshot = await buildPrintDocument(source);
  const frame = document.createElement('iframe');
  frame.title = 'Bản in MarPilot';
  frame.dataset.pdfPreview = '';
  Object.assign(frame.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${source.getBoundingClientRect().width}px`,
    height: `${innerHeight}px`,
    border: '0',
  });
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve();
    frame.onerror = () => reject(new Error('Không mở được bản in.'));
  });
  frame.srcdoc = `<!doctype html>${snapshot.documentElement.outerHTML}`;
  document.body.append(frame);
  try {
    await loaded;
    const printWindow = frame.contentWindow!;
    await printWindow.document.fonts.ready;
    await Promise.all(
      [...printWindow.document.images].map((image) =>
        image.decode().catch(() => {})
      )
    );
    const cleanup = () => {
      frame.remove();
      clearTimeout(timer);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
    const timer = setTimeout(cleanup, 300000);
    printWindow.addEventListener('afterprint', cleanup, { once: true });
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    frame.remove();
    throw error;
  }
}
