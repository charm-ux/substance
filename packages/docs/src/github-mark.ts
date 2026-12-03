// The GitHub mark (the Invertocat), used per GitHub's logo guidelines (https://github.com/logos): only to link to
// Substance's repository, unmodified, in black on a light scheme and white on a dark one. It is GitHub's trademark and
// artwork, not Substance's and not material-web's: it is not licensed under Apache-2.0, and nothing here grants any
// right in it. GITHUB_INVERTOCAT_BLACK_SVG is, byte for byte, SVG/GitHub_Invertocat_Black.svg from GitHub's logo
// package (https://brand.github.com/GitHub_Logos.zip): 1559 bytes, SHA-256
// 693d7abe6f899646cc2e96856723b45e95f71885a54910b2749f6decdf7e1ee1 (tests/site/github-mark.test.mjs). The package's
// GitHub_Invertocat_White.svg differs from it only in the path's fill and the clip path's id; the app bar sets that
// fill (src/shell.ts, .github-mark), so on a dark scheme the mark renders as the white file.
import { html } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

export const GITHUB_INVERTOCAT_BLACK_SVG = `<svg width="98" height="96" viewBox="0 0 98 96" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_730_27126)">
<path d="M41.4395 69.3848C28.8066 67.8535 19.9062 58.7617 19.9062 46.9902C19.9062 42.2051 21.6289 37.0371 24.5 33.5918C23.2559 30.4336 23.4473 23.7344 24.8828 20.959C28.7109 20.4805 33.8789 22.4902 36.9414 25.2656C40.5781 24.1172 44.4062 23.543 49.0957 23.543C53.7852 23.543 57.6133 24.1172 61.0586 25.1699C64.0254 22.4902 69.2891 20.4805 73.1172 20.959C74.457 23.543 74.6484 30.2422 73.4043 33.4961C76.4668 37.1328 78.0937 42.0137 78.0937 46.9902C78.0937 58.7617 69.1934 67.6621 56.3691 69.2891C59.623 71.3945 61.8242 75.9883 61.8242 81.252L61.8242 91.2051C61.8242 94.0762 64.2168 95.7031 67.0879 94.5547C84.4102 87.9512 98 70.6289 98 49.1914C98 22.1074 75.9883 6.69539e-07 48.9043 4.309e-07C21.8203 1.92261e-07 -1.9479e-07 22.1074 -4.3343e-07 49.1914C-6.20631e-07 70.4375 13.4941 88.0469 31.6777 94.6504C34.2617 95.6074 36.75 93.8848 36.75 91.3008L36.75 83.6445C35.4102 84.2188 33.6875 84.6016 32.1562 84.6016C25.8398 84.6016 22.1074 81.1563 19.4277 74.7441C18.375 72.1602 17.2266 70.6289 15.0254 70.3418C13.877 70.2461 13.4941 69.7676 13.4941 69.1934C13.4941 68.0449 15.4082 67.1836 17.3223 67.1836C20.0977 67.1836 22.4902 68.9063 24.9785 72.4473C26.8926 75.2227 28.9023 76.4668 31.2949 76.4668C33.6875 76.4668 35.2187 75.6055 37.4199 73.4043C39.0469 71.7773 40.291 70.3418 41.4395 69.3848Z" fill="black"/>
</g>
<defs>
<clipPath id="clip0_730_27126">
<rect width="98" height="96" fill="white"/>
</clipPath>
</defs>
</svg>
`;

/** The mark for the app bar's GitHub link, hidden from assistive technology (the link is named "GitHub repository"). */
export const githubMark = html`<span class="github-mark" aria-hidden="true"
  >${unsafeHTML(GITHUB_INVERTOCAT_BLACK_SVG)}</span
>`;
