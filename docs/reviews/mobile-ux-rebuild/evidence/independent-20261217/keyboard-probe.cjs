// Render-branch probe only. Uses actual TSX with stubbed React hooks, native elements, ports and controller.
const fs=require('node:fs'), ts=require('typescript'), path=require('node:path'), Module=require('node:module')
let current, i, state, callbacks, height, fontScale, encounter
function render(fn,props={}) { current=fn.name; i=0; return fn(props) }
const React={useState(initial){
  const k=current+':'+ i++
  if(!state.has(k))state.set(k,initial)
  return [state.get(k),v=>{state.set(k,typeof v==='function'?v(state.get(k)):v)}]
},useRef:v=>({current:v}),useEffect:fn=>fn()}
const jsx=(type,props)=>({type,props})
const theme={space:{},type:{},text:{},onRaised:{},bg:{},border:{}}
const stubs={
  'react':React, 'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'Fragment'},
  'react-native':{Keyboard:{isVisible:()=>false,addListener:(name,f)=>{callbacks[name]=f;return {remove(){}}}},StyleSheet:{create:s=>s},useWindowDimensions:()=>({height,fontScale}),Text:'Text',ScrollView:'ScrollView',View:'View'},
  'useTheme':()=>({theme,themeIdForWorld:()=>0}),THEMES:[theme],useSafeAreaInsets:()=>({top:0}),useNavigation:()=>({}),
  usePlayController:()=>({projection:{campaignStatus:'active',stateVersion:2},intent:'',busy:false,turns:[],sceneEncounterOptions:[],encounter:encounter?{status:'active',actors:[]}:null}),
  useCampaignProgress:()=>null,useContextualActions:()=>[],typeStyle:()=>({}),recordStartupEvent:()=>{},canSubmitCampaignAction:()=>true,
}
function load(rel){
 const filename=path.resolve('mobile/src/ui',rel+'.tsx'), src=fs.readFileSync(filename,'utf8')
 const m=new Module(filename,module)
 m.filename=filename
 m.require=name=>stubs[name]??new Proxy({}, {get(_,key){return stubs[key]??key}})
 m._compile(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename)
 return m.exports
}
const {PlayActionArea}=load('features/play/PlayActionArea')
stubs.PlayActionArea=PlayActionArea
const {PlayScreen}=load('screens/PlayScreen')
function getNodes(){
 const result=[]
 function walk(node){
   if(Array.isArray(node))return node.forEach(walk)
   if(!node?.props)return
   if(typeof node.type==='function')return walk(render(node.type,node.props))
   if(node.props.visible===false)return
   if(node.props.testID)result.push(node.props)
   walk(node.props.children)
   if(node.type==='NarrativeFeed')walk(node.props.footer)
 }
 walk(render(PlayScreen))
 return result
}
function count(){ const nodes=getNodes();return {input:nodes.filter(n=>n.testID==='play-composer').length,submit:nodes.filter(n=>n.testID==='play-submit').length} }
for (const sc of [[720,1],[640,2]])for (const conflict of [false,true]){
 ;[height,fontScale]=sc; encounter=conflict; callbacks={}; state=new Map()
 if(!encounter)getNodes().find(n=>n.testID==='play-write').onPress()
 const before=count()
 callbacks.keyboardDidShow()
 const shown=count()
 console.log(JSON.stringify({height,fontScale,encounter,before,shown}))
}
