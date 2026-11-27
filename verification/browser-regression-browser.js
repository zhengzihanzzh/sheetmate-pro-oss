(async()=>{
 const store=window.__sm.useStore,wait=ms=>new Promise(r=>setTimeout(r,ms));
 const results=[],check=(name,ok,extra={})=>results.push({name,ok,...extra});
 check('原生主题按钮',document.documentElement.dataset.theme==='light');
 check('刷新恢复自定义颜色',store.getState().settings.messageColors.dark.user==='#ffff00'&&store.getState().settings.messageColors.dark.tool==='#0055aa');
 const reset=(mode='preview')=>{const s=store.getState();store.setState({activePane:'A',prompt:null,panes:Object.fromEntries(Object.entries(s.panes).map(([id,p])=>[id,{...p,cell:null,text:'',original:'',annotations:[],locked:false,forcedType:null,mode}])),settings:{...s.settings,paneCount:1,columnTypes:{},assign:'active'}})};
 const demo=await(await fetch('/dialog-demo.json')).json(),samples=await(await fetch('/detect-sheet-fixtures.json')).json();
 reset();window.feed('B8',JSON.stringify(demo,null,2));await wait(100);
 const st=store.getState();store.setState({search:{...st.search,query:'预览测试',current:0}});await wait(100);const searchCount=store.getState().search.counts.A;check('对话搜索',searchCount>0,{count:searchCount});
 const pane=store.getState().panes.A;store.setState({panes:{...store.getState().panes,A:{...pane,annotations:[{id:'theme-ann',start:pane.text.indexOf('预览测试'),end:pane.text.indexOf('预览测试')+4,kind:'color',color:'yellow',source:'manual'}]}}});
 const before=JSON.stringify(store.getState().panes);document.querySelector('.theme-toggle').click();await wait(100);check('主题保留消息和标注',before===JSON.stringify(store.getState().panes));check('主题保留搜索',store.getState().search.counts.A===searchCount);
 const alias=[{role:'USER',message_index:41,content:'右侧'},{role:'developer',content:'左侧'},{role:'ai',content:'助手'},{role:'function',name:'Legacy',content:'工具返回'},{role:'assistant',content:null,function_call:{name:'Legacy',arguments:'not-json'}},{role:'assistant',content:[{type:'tool_use',id:'anthropic_demo',name:'Read',input:{path:'demo.txt'}}]}];
 reset();window.feed('X1',JSON.stringify({messages:alias}));await wait(100);check('显式message_index',document.querySelector('.dlg-role-label').textContent==='#41 USER');check('角色别名左右布局',JSON.stringify([...document.querySelectorAll('.dlg-msg')].map(e=>getComputedStyle(e).alignSelf))===JSON.stringify(['flex-end','flex-start','flex-start','flex-start','flex-start','flex-start']));check('旧function_call和tool_use',document.querySelectorAll('.tool-call').length===2);
 const xml=samples.find(x=>x.cell==='B5');reset();window.feed(xml.cell,xml.text);await wait(60);check('XML预览',document.querySelector('.type-select').selectedOptions[0].textContent==='自动·XML');
 const json=samples.find(x=>x.cell==='B4');reset();window.feed(json.cell,json.text);await wait(80);document.querySelector('.ph-right .seg button:nth-child(3)').click();await wait(100);let cm=document.querySelector('.cm-editor');check('暗色编辑器',getComputedStyle(cm).backgroundColor==='rgb(35, 38, 45)');
 const content=document.querySelector('.cm-content');const viewContainer=content.closest('.cm-editor');
 const state=store.getState();store.setState({panes:{...state.panes,A:{...state.panes.A,text:state.panes.A.text+'\n',annotations:[{id:'draft-note',start:0,end:1,kind:'note',note:'草稿测试',source:'manual'}]}}});await wait(60);const saved=JSON.stringify(store.getState().panes.A);document.querySelector('.theme-toggle').click();await wait(80);check('主题切换保留编辑器实例',document.querySelector('.cm-editor')===viewContainer);check('主题切换保留草稿和备注',saved===JSON.stringify(store.getState().panes.A));
 reset();store.setState({search:{...store.getState().search,query:''}});
 for(const theme of ['light','dark']){let s=store.getState();store.setState({settings:{...s.settings,theme}});for(const cell of ['B6','B12']){reset();window.feed(cell,samples.find(x=>x.cell===cell).text);await wait(100);const stage=document.querySelector('.frame-viewport').getBoundingClientRect(),frame=document.querySelector('.frame-wrap iframe').getBoundingClientRect();check(theme+' '+cell+'填满',Math.abs(stage.height-frame.height)<1,{height:frame.height});}}
 reset();window.feed('B8',JSON.stringify(demo,null,2));await wait(100);return {checks:results,ok:results.every(x=>x.ok)};
})()
