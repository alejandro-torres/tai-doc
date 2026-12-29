import { createComponent } from "../../../js/component-generator.js";

const tagName = 'component-bloque-3-tema-02';
const htmlFilename = 'tema-02.html';

const baseUrl = import.meta.url.substring(0, import.meta.url.lastIndexOf('/') + 1);
createComponent(tagName, baseUrl + htmlFilename);
