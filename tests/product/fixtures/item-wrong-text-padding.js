// Negative control for the token diff (list.tokens.spec.mjs): md-item, the labs layout element md-list-item renders, with
// one rule appended to its own stylesheet (1px of block padding on its text column), registered as md-item before
// Substance's list item module loads; that module's registration of md-item then keeps this one. Test fixture only;
// never shipped.
import { Item } from '/lib/substance/labs/item/internal/item.js';
import { styles } from '/lib/substance/labs/item/internal/item-styles.cssresult.js';

const wrong = new CSSStyleSheet();
wrong.replaceSync('.text { padding-block: 1px; }');

customElements.define('md-item', class extends Item {
  static styles = [styles, wrong];
});

await import('/lib/substance/list/list.js');
await import('/lib/substance/list/list-item.js');
