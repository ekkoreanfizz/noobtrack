/**
 * Hidden amounts (the eye of the menu): each element whose own text holds an amount is marked `data-amount`, and `index.css`
 * blurs it. Labels, dates and percentages stay readable. An amount: a figure followed by « € », by « k » (axis of a chart), or with
 * thousands (« 24 500 », its « € » is sometimes in the element next to it) unless it is a percentage.
 */
const AMOUNT = /\d[\d\s.,]*(?:k|M|Md|millions?|milliards?)?\s*(?:€|\$|euros?\b)|\d\s*k\s*$|(?<![\d,.])\d{1,3}\s\d{3}(?!\d)(?![\d\s,]*%)/;

/** Text written directly in an element: React cuts « 24 500 € » into several pieces. */
const ownText = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.nodeValue).join('');

function check(el: Element): void {
  // A piece of a chart's text or a line of a list cannot be blurred alone: the whole is.
  const target = el.closest('text, select') ?? el;
  const text = target === el ? ownText(el) : target.textContent ?? '';
  const amount = AMOUNT.test(text);
  if (amount !== target.hasAttribute('data-amount')) target.toggleAttribute('data-amount', amount);
}

function checkAll(root: Element): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.parentElement) check(walker.currentNode.parentElement);
}

/** Marks the amounts, now and at each change of the page (before it is drawn). Returns what stops it. */
export function markAmounts(): () => void {
  checkAll(document.body);
  const seen = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.target instanceof Element) check(c.target);
      else if (c.target.parentElement) check(c.target.parentElement);
      for (const n of c.addedNodes) if (n instanceof Element) checkAll(n);
    }
  });
  seen.observe(document.body, { childList: true, characterData: true, subtree: true });
  return () => {
    seen.disconnect();
    for (const el of document.querySelectorAll('[data-amount]')) el.removeAttribute('data-amount');
  };
}
