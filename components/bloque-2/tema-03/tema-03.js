import { createComponent } from "../../../js/component-generator.js";

const tagName = 'component-bloque-2-tema-03';
const htmlFilename = 'tema-03.html';

const baseUrl = import.meta.url.substring(0, import.meta.url.lastIndexOf('/') + 1);
createComponent(tagName, baseUrl + htmlFilename);
