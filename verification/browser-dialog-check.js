(async () => {
 const store=window.__sm.useStore, demo=await(await fetch('/dialog-demo.json')).json();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const state=store.getState(),panes=Object.fromEntries(Object.entries(state.panes).map(([id,p])=>[id,{...p,text:'',original:'',cell:null,forcedType:null,annotations:[],locked:false,mode:'preview'}]));
 store.setState({activePane:'A',panes,settings:{...state.settings,paneCount:1,assign:'active',theme:'light',columnTypes:{}}});
 document.documentElement.style.setProperty('--w','960px');
 window.feed('B8',JSON.stringify(demo,null,2));await wait(250);
 const errors=[];window.addEventListener('error',e=>{if(e.message)errors.push(e.message)});window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const messages=[...document.querySelectorAll('.dlg-msg')];
 const checks=messages.map((el,i)=>({index:i,header:el.querySelector('.dlg-role-label').textContent,role:demo.messages[i].role,alignment:getComputedStyle(el).alignSelf,background:getComputedStyle(el).backgroundColor,ok:el.dataset.messageIndex===String(i)&&el.querySelector('.dlg-role-label').textContent===`#${i} ${demo.messages[i].role.toUpperCase()}`&&getComputedStyle(el).alignSelf===(demo.messages[i].role==='user'?'flex-end':'flex-start')}));
 const tools={calls:document.querySelectorAll('.tool-call').length,results:document.querySelectorAll('.tool-result').length,jsonReturn:document.querySelector('[data-message-index="9"] .dlg-json').textContent.includes('0.95'),nullAssistantContent:!document.querySelector('[data-message-index="6"]').textContent.includes('null'),thinking:document.querySelectorAll('details.think').length,image:document.querySelectorAll('.dlg-img').length};
 const layoutWidths=[];
 for(const width of [360,520,960]) {document.documentElement.style.setProperty('--w',width+'px');await wait(50);const root=document.querySelector('.dialog-view').getBoundingClientRect();const rects=[...document.querySelectorAll('.dlg-msg')].map(el=>({rect:el.getBoundingClientRect(),right:el.classList.contains('align-right')}));layoutWidths.push({width,ok:rects.every(({rect,right})=>rect.left>=root.left-1&&rect.right<=root.right+1&&(right?Math.abs(rect.right-root.right)<3:Math.abs(rect.left-root.left)<3))});}
 document.documentElement.style.setProperty('--w','960px');
 const before=JSON.stringify(store.getState().panes),lightColors=store.getState().settings.messageColors;
 document.querySelector('.theme-toggle').click();await wait(60);
 const darkChecks=[...document.querySelectorAll('.dlg-msg')].map((el,i)=>({index:i,background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,ok:getComputedStyle(el).backgroundColor!==checks[i].background}));
 const dataUnchanged=before===JSON.stringify(store.getState().panes);
 const result={messageChecks:checks,tools,widths:layoutWidths,darkChecks,dataUnchanged,theme:document.documentElement.dataset.theme,errors};
 result.ok=checks.length===13&&checks.every(x=>x.ok)&&tools.calls===2&&tools.results===2&&tools.jsonReturn&&tools.nullAssistantContent&&tools.thinking===1&&tools.image===1&&layoutWidths.every(x=>x.ok)&&darkChecks.every(x=>x.ok)&&dataUnchanged&&result.theme==='dark'&&errors.length===0;
 window.__sm130report=result;return result;
})()
