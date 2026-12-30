import { createComponent } from "../../../js/component-generator.js";

const tagName = 'component-bloque-5-indice';
const htmlFilename = 'indice.html';

const baseUrl = import.meta.url.substring(0, import.meta.url.lastIndexOf('/') + 1);
createComponent(tagName, baseUrl + htmlFilename);
