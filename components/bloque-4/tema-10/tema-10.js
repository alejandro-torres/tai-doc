import { createComponent } from "../../../js/component-generator.js";

const tagName = 'component-bloque-4-tema-10';
const htmlFilename = 'tema-10.html';

const baseUrl = import.meta.url.substring(0, import.meta.url.lastIndexOf('/') + 1);
createComponent(tagName, baseUrl + htmlFilename);
