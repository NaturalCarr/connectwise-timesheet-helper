import {mountRakeSettingsGear} from './rake-settings.mjs';
const button=document.getElementById('open-rake');
const card=document.createElement('section');card.className='rake-shortcut-card';button.insertAdjacentElement('beforebegin',card);
const title=document.createElement('h3');title.textContent='IIQ Rake';card.append(title);
const text=document.createElement('p');text.textContent='Read IIQ statuses and review updates for your open CW tickets.';card.append(text,button);
mountRakeSettingsGear(card);
