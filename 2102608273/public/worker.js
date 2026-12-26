import {generate} from './engine.js'
self.onmessage=({data:{plan,seed}})=>{
try{postMessage({result:generate(plan,seed,p=>postMessage({p}))})}catch(e){postMessage({error:e.message})}
}
