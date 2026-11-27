(async()=>{const st=window.__sm.useStore,s=st.getState();const wait=ms=>new Promise(r=>setTimeout(r,ms));
 st.setState({settingsOpen:true,settings:{...s.settings,theme:'light'}});await wait(80);
 const darkBefore=JSON.stringify(st.getState().settings.messageColors.dark);const colors={SYSTEM:'#bbbbbb',USER:'#aaddff',ASSISTANT:'#ddddff',TOOL:'#ddbbff'};
 for(const [role,value] of Object.entries(colors)){const e=document.querySelector(`input[aria-label="${role}消息底色"]`);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(20);}
 const allRoles=Object.entries(colors).every(([role,c])=>st.getState().settings.messageColors.light[role.toLowerCase()]===c);
 const independent=JSON.stringify(st.getState().settings.messageColors.dark)===darkBefore;
 const reset=()=>[...document.querySelectorAll('.message-color-settings button')].find(b=>b.textContent==='恢复当前模式默认底色').click();reset();await wait(30);
 const resetLight=JSON.stringify(st.getState().settings.messageColors.light)===JSON.stringify({system:'#f2f3f5',user:'#e8f0ff',assistant:'#ffffff',tool:'#f1eafb'});
 st.setState({settings:{...st.getState().settings,theme:'dark'}});await wait(30);reset();await wait(30);
 const resetDark=JSON.stringify(st.getState().settings.messageColors.dark)===JSON.stringify({system:'#30343d',user:'#253f63',assistant:'#282c34',tool:'#3a2e4b'});
 st.setState({settingsOpen:false});document.querySelector('.pane-scroll').scrollTop=450;await wait(50);return {allRoles,independent,resetLight,resetDark,ok:allRoles&&independent&&resetLight&&resetDark};})()
