import { createComponent } from "../../../js/component-generator.js";

const tagName = 'component-bloque-1-tema-07';
const htmlFilename = 'tema-07.html';

const baseUrl = import.meta.url.substring(0, import.meta.url.lastIndexOf('/') + 1);
createComponent(tagName, baseUrl + htmlFilename);
