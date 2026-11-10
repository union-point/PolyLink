import { bindAttribute } from '../i18n/runtime.js';
import { DataError } from '../data/errors.js';
import { plainText } from '../shared/content.js';
import { forum } from '../services/index.js';
import { bootstrap, pending } from '../shared/ui.js';
import { createEditor } from './editor.js';
import { categoryOptions } from './view.js';
import { createRequestKey } from './contracts.js';

export async function initializeTopicCreation() {
  if (!await bootstrap()) return;
  const form=document.querySelector('.new-topic-form'), textarea=form.elements.content;
  form.elements.title.maxLength=255;
  categoryOptions(form.elements.categoryCode,await forum.categories());
  const host=document.createElement('div');textarea.replaceWith(host);
  const editor=createEditor(host),request=createRequestKey();
  editor.element.id='topic-content';editor.element.setAttribute('aria-labelledby','topic-content-label');bindAttribute(editor.element,'aria-label','forum.description');
  form.onsubmit=event=>{
    event.preventDefault();
    pending(form.querySelector('[type="submit"]'),form,async()=>{
      if(!form.elements.title.value.trim())throw new DataError('VALIDATION','forum.titleRequired',{title:'forum.titleRequired'});
      if(!form.elements.categoryCode.value)throw new DataError('VALIDATION','forum.categoryRequired',{categoryCode:'forum.categoryRequired'});
      const content=editor.get();if(!plainText(content).trim())throw new DataError('VALIDATION','forum.contentRequired',{content:'forum.contentRequired'});
      const data={title:form.elements.title.value,categoryCode:form.elements.categoryCode.value,content};
      const topic=await forum.create({...data,requestId:request.for(data)});request.clear();location.href=`topic.html?id=${encodeURIComponent(topic.id)}`;
    });
  };
}
