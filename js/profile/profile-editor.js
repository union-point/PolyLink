import { profiles } from '../services/index.js';
import { profileUpdate } from './contracts.js';
import { pending, notify, confirmAction } from '../shared/ui.js';
import { bindText } from '../i18n/runtime.js';

export class InlineEditor {
  constructor() {
    this.card = document.querySelector('.intro-card');
    this.primary = this.card.querySelector('.primary-btn');
    this.secondary = this.card.querySelector('.secondary-btn');
    this.isEditing = false;
    this.saving = false;
    this.elements = [this.card.querySelector('.job-title'), this.card.querySelector('.desc p')];
    window.addEventListener('beforeunload',event=>{if(this.isEditing&&this.elements.some((el,i)=>el.textContent!==this.original[i])){event.preventDefault();event.returnValue='';}});
    this.secondary.onclick = () => this.isEditing ? this.cancel() : this.startEditing();
    this.primary.onclick = () => this.isEditing ? this.save() : this.onAdd?.();
  }
  startEditing() {
    if (this.isEditing) return;
    this.isEditing = true; this.original = this.elements.map(element => element.textContent);
    this.elements.forEach(element => { element.contentEditable = 'true'; element.style.outline = '1px solid #0073b1'; element.style.borderRadius = '12px'; element.style.padding = '8px'; });
    bindText(this.primary, 'profile.save'); bindText(this.secondary, 'profile.cancel'); this.elements[0].focus();
  }
  async save() {
    if (!this.isEditing || this.saving) return;
    this.saving = true;
    this.secondary.disabled = true;
    const saved = await pending(this.primary, this.card, async () => {
      const user = await profiles.update(profileUpdate({jobTitle:this.elements[0].textContent,description:this.elements[1].textContent}));
      this.elements[0].textContent = user.jobTitle; this.elements[1].textContent = user.description;
    });
    this.saving = false; this.secondary.disabled = false;
    if (saved) { this.finish(); notify({messageKey:'profile.saved'}); }
  }
  async cancel() {
    if (!this.isEditing || this.saving) return;
    if (this.elements.some((element,index)=>element.textContent!==this.original[index]) && !await confirmAction({messageKey:'profile.discard'})) return;
    this.elements.forEach((element, index) => { element.textContent = this.original[index]; });
    this.finish();
  }
  finish() {
    this.elements.forEach(element => { element.contentEditable = 'false'; element.style.outline = ''; element.style.padding = ''; });
    this.isEditing = false; bindText(this.primary, 'profile.addSection'); bindText(this.secondary, 'profile.edit'); this.secondary.focus();
  }
}
