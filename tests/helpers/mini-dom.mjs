/**
 * Panel parcalarini Node'da calistirmaya yeten kucuk DOM: eleman agaci,
 * siniflar, nitelikler, olaylar. Yerlesim ve CSS yok.
 */
class ClassList {
  constructor(element) { this.element = element; }
  get list() { return this.element.className.split(/\s+/).filter(Boolean); }
  contains(name) { return this.list.includes(name); }
  add(...names) { this.element.className = [...new Set([...this.list, ...names])].join(" "); }
  remove(...names) { this.element.className = this.list.filter((name) => !names.includes(name)).join(" "); }
  toggle(name, force = !this.contains(name)) { if (force) this.add(name); else this.remove(name); return force; }
}

export class MiniElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.className = "";
    this.classList = new ClassList(this);
    this.children = [];
    this.attributes = new Map();
    this.dataset = {};
    this.hidden = false;
    this.listeners = new Map();
    this.text = "";
    const values = new Map();
    this.style = { setProperty: (key, value) => values.set(key, value), getPropertyValue: (key) => values.get(key) ?? "" };
  }
  get textContent() { return this.text + this.children.map((child) => child.textContent).join(""); }
  set textContent(value) { this.children = []; this.text = String(value); }
  set innerHTML(value) {
    const child = new MiniElement(/^<(\w+)/.exec(value)?.[1] ?? "span");
    child.className = /class="([^"]*)"/.exec(value)?.[1] ?? "";
    child.markup = value;
    this.children = [child];
  }
  get firstElementChild() { return this.children[0] ?? null; }
  get childElementCount() { return this.children.length; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this.attributes.set(key, String(value)); }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  addEventListener(type, listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  emit(type, event = {}) { for (const listener of this.listeners.get(type) ?? []) listener({ preventDefault() {}, stopPropagation() {}, ...event }); }
  /** Parmak ayni yerde inip kalkiyor; `at` ayri yerlerdeki karolar icin. */
  tap(at = {}) { for (const type of ["pointerdown", "pointerup"]) this.emit(type, { pointerId: 1, pointerType: "touch", button: 0, clientX: 0, clientY: 0, ...at }); }
  focus() {}
  cloneNode() { const copy = new MiniElement(this.tagName); copy.className = this.className; copy.markup = this.markup; return copy; }
  all(test) { return this.children.flatMap((child) => [...(test(child) ? [child] : []), ...child.all(test)]); }
  /** Yalnizca tek sinif secicisi: panel baskasini kullanmiyor. */
  /** Yalnizca son parca: `.sinif` ya da etiket adi. */
  querySelectorAll(selector) {
    const last = selector.split(" ").at(-1);
    return this.all((element) => last.startsWith(".") ? element.classList.contains(last.slice(1)) : element.tagName.toLowerCase() === last);
  }
  querySelector(selector) { return this.all((element) => element.classList.contains(selector.slice(1)))[0] ?? null; }
}

export function installMiniDom() {
  globalThis.document ??= { createElement: (tag) => new MiniElement(tag) };
}
