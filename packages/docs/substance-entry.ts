// Browser-only entry: registers every Substance component in the package root and loads the site stylesheet.
// Never import this from pages/ or server/ — custom element registration needs a browser. Loaded by app-main.ts.
import './src/substance.css';

// Re-exported so later example documents can import Substance's API from this same bundle.
export * from '@charm-ux/substance';
