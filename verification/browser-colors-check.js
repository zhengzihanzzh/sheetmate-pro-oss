(async () => {
 const store=window.__sm.useStore,wait=ms=>new Promise(r=>setTimeout(r,ms)),settingsBefore=store.getState().settings;
 const setInput=(label,value)=>{const e=document.querySelector(`input[aria-label="${label}"]`);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));};
 setInput('USER消息底色','#ffff00');await wait(70);setInput('TOOL消息底色','#0055aa');await wait(70);
 const user=document.querySelector('.dlg-msg.role-user'),tool=document.querySelector('.dlg-msg.role-tool');
 const colorCheck={userBg:getComputedStyle(user).backgroundColor,userText:getComputedStyle(user).color,toolBg:getComputedStyle(tool).backgroundColor,toolText:getComputedStyle(tool).color};
 const lightKept=JSON.stringify(store.getState().settings.messageColors.light)===JSON.stringify(settingsBefore.messageColors.light);
 const savedBefore=JSON.stringify(store.getState().panes);
 document.querySelector('.modal .x').click();await wait(500);
 const persisted=JSON.parse(localStorage.getItem('mock-chrome-storage'))['sm:state'];
 const result={colorCheck,lightKept,unchangedPane:savedBefore===JSON.stringify(store.getState().panes),persistedTheme:persisted.settings.theme,persistedUser:persisted.settings.messageColors.dark.user,persistedTool:persisted.settings.messageColors.dark.tool};
 result.ok=colorCheck.userBg==='rgb(255, 255, 0)'&&colorCheck.userText==='rgb(0, 0, 0)'&&colorCheck.toolBg==='rgb(0, 85, 170)'&&colorCheck.toolText==='rgb(255, 255, 255)'&&lightKept&&result.unchangedPane&&result.persistedTheme==='dark'&&result.persistedUser==='#ffff00'&&result.persistedTool==='#0055aa';return result;
})()
