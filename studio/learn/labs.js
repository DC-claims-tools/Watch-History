
window.AcademyLabs=(()=>{
"use strict";
const S=window.Studio,{$,e,n,fmt,btn,attr,panel,empty,grid,section,field,say}=S;
let current="python",traceIndex=0,traceResult="",sqlResult=null,formulaResult="",subnetResult=null,webResult="",statsResult="";
const F=(k,l,t="text",options=[],v="")=>[k,l,t,options,v,false];
const trace=[
["Variables","x = 4\ny = x * 3\nprint(y + 2)","14","4 × 3 + 2 = 14."],
["Floor division","print(19 // 4)","4","There are four complete groups of 4 in 19."],
["String normalization","name = '  DATA  '\nprint(name.strip().lower())","data","strip removes whitespace; lower converts to lowercase."],
["Lists","items = [2, 4, 6]\nitems.append(8)\nprint(len(items))","4","The list contains four elements after append."],
["Loops","total = 0\nfor i in range(1, 5):\n    total += i\nprint(total)","10","The loop adds 1 + 2 + 3 + 4."],
["Conditional","score = 72\nif score >= 80:\n    print('A')\nelif score >= 60:\n    print('B')\nelse:\n    print('C')","B","72 satisfies the second condition."],
["Dictionaries","r = {'price': 9}\nprint(r.get('weight', 0))","0","The requested key is missing; get returns its default."],
["Function","def net(a, b):\n    return a - b\nprint(net(120, 35))","85","Return 120 minus 35."],
["Comprehension","values = [3, 5, 8, 10]\nprint(sum(x for x in values if x >= 8))","18","Only 8 and 10 satisfy the condition."],
["Error handling","try:\n    print(int('abc'))\nexcept ValueError:\n    print('invalid')","invalid","int cannot convert abc to an integer, so the except branch runs."],
["Indexing","names = ['A', 'B', 'C']\nprint(names[-1])","C","Index -1 selects the last element."],
["Boolean logic","a = 5\nb = 8\nprint(a < b and b > 10)","False","The first condition is true but the second is false."]
];
const rows=[
{id:1,category:"Groceries",store:"A",amount:12.5},
{id:2,category:"Transport",store:"B",amount:8},
{id:3,category:"Groceries",store:"B",amount:22},
{id:4,category:"Education",store:"A",amount:35},
{id:5,category:"Transport",store:"A",amount:4},
{id:6,category:"Groceries",store:"C",amount:18},
{id:7,category:"Education",store:"B",amount:15},
{id:8,category:"Groceries",store:"A",amount:7.5}
];
let sql={category:"All",min:"",aggregate:"Rows",group:"None",order:"ID ascending"};
const sqlTasks=[
["Return grocery records priced at 15 or more.",{category:"Groceries",min:15,aggregate:"Rows",group:"None"},[3,6]],
["Calculate the total of Transport amounts.",{category:"Transport",min:0,aggregate:"SUM",group:"None"},12],
["Count all Education records.",{category:"Education",min:0,aggregate:"COUNT",group:"None"},2],
["Calculate the average of all Groceries amounts.",{category:"Groceries",min:0,aggregate:"AVG",group:"None"},15],
["Group all records by category and calculate each category total.",{category:"All",min:0,aggregate:"SUM",group:"category"},{Education:50,Groceries:60,Transport:12}]
];
let task=0;
const tbl=(headers,rows)=>'<div class="tablewrap"><table><thead><tr>'+headers.map(x=>'<th>'+e(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+e(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const form=(id,html,label)=>'<form data-form="'+id+'"><div class="fields">'+html+'</div><div class="actions"><button class="btn primary">'+e(label)+'</button></div></form>';
const exact=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
function sqlRun(v){
 const cat=["All","Groceries","Transport","Education"].includes(v.category)?v.category:"All";
 const min=String(v.min??"").trim()===""?null:Number(v.min);if(min!==null&&(!Number.isFinite(min)||min<0))throw Error("Enter a valid nonnegative minimum.");
 const agg=["Rows","SUM","COUNT","AVG"].includes(v.aggregate)?v.aggregate:"Rows",group=agg==="Rows"?"None":(["category","store"].includes(v.group)?v.group:"None"),order=["ID ascending","Amount ascending","Amount descending"].includes(v.order)?v.order:"ID ascending";
 sql={category:cat,min:min??"",aggregate:agg,group,order};
 let filtered=rows.filter(r=>(cat==="All"||r.category===cat)&&(min===null||r.amount>=min));
 const orderBy=order==="Amount ascending"?"amount ASC":order==="Amount descending"?"amount DESC":"id ASC";
 const where=[cat==="All"?"":"category = '"+cat+"'",min===null?"":"amount >= "+min].filter(Boolean);
 let query=agg==="Rows"?"SELECT id, category, store, amount FROM expenses":"SELECT "+(group!=="None"?group+", ":"")+(agg==="COUNT"?"COUNT(*)":agg+"(amount)")+" AS result FROM expenses";
 if(where.length)query+=" WHERE "+where.join(" AND ");if(agg!=="Rows"&&group!=="None")query+=" GROUP BY "+group;if(agg==="Rows")query+=" ORDER BY "+orderBy;query+=";";
 let headers,values,answer;
 if(agg==="Rows"){filtered=[...filtered].sort((a,b)=>order==="Amount ascending"?a.amount-b.amount:order==="Amount descending"?b.amount-a.amount:a.id-b.id);headers=["ID","Category","Store","Amount (CAD)"];values=filtered.map(r=>[r.id,r.category,r.store,fmt(r.amount,2)]);answer=filtered.map(r=>r.id).sort((a,b)=>a-b)}
 else{const calc=a=>agg==="COUNT"?a.length:agg==="SUM"?a.length?a.reduce((s,r)=>s+r.amount,0):null:a.length?a.reduce((s,r)=>s+r.amount,0)/a.length:null;
 if(group==="None"){let result=calc(filtered);headers=[agg];values=[[result===null?"NULL":fmt(result,2)]];answer=result}
 else {const groups={};for(const r of filtered)(groups[r[group]]??=[]).push(r);headers=[group,agg];answer=Object.fromEntries(Object.keys(groups).sort().map(k=>[k,calc(groups[k])]));values=Object.entries(answer).map(([k,v])=>[k,fmt(v,2)])}}
 const target=sqlTasks[task][2],matched=JSON.stringify(answer)===JSON.stringify(target);
 return {query,headers,values,matched};
}
const cells={A1:10,A2:15,A3:5,A4:20,A5:0,B1:2,B2:4,B3:6,B4:8,B5:10};
const sheetTasks=[
["Calculate the total of A1:A5.","=SUM(A1:A5)",50],
["Calculate the average of B1:B5.","=AVERAGE(B1:B5)",6],
["Calculate the largest value in A1:A5.","=MAX(A1:A5)",20],
["Multiply A2 by B2.","=A2*B2",60],
["Count numeric cells in B1:B5.","=COUNT(B1:B5)",5],
["Add A1 and B1, then multiply by 2.","=(A1+B1)*2",24]
];
let sheetIndex=0,formula="";
function calculateFormula(raw){
 let s=String(raw).toUpperCase().trim().replace(/\s+/g,"");if(!s.startsWith("="))throw Error("Start your formula with =.");s=s.slice(1);
 const get=k=>{if(!Object.hasOwn(cells,k))throw Error("Unknown cell: "+k);return cells[k]};
 const group=s.match(/^(SUM|AVERAGE|MIN|MAX|COUNT)\(([AB][1-5]):([AB][1-5])\)$/);
 if(group){let [,fn,a,b]=group,ac=a.charCodeAt(0),bc=b.charCodeAt(0),ar=Number(a[1]),br=Number(b[1]),v=[];for(let c=Math.min(ac,bc);c<=Math.max(ac,bc);c++)for(let r=Math.min(ar,br);r<=Math.max(ar,br);r++)v.push(get(String.fromCharCode(c)+r));return fn==="SUM"?v.reduce((s,x)=>s+x,0):fn==="AVERAGE"?v.reduce((s,x)=>s+x,0)/v.length:fn==="MIN"?Math.min(...v):fn==="MAX"?Math.max(...v):v.length}
 const token=s.match(/[AB][1-5]|\d+(?:\.\d+)?|[()+*/-]/g);if(!token||token.join("")!==s||token.length>100)throw Error("Supported: cell references, numbers, + - * /, parentheses, and the listed range functions.");
 let i=0;
 function factor(){let t=token[i++];if(t==="("){let v=expr();if(token[i++]!==")")throw Error("Missing closing parenthesis.");return v}if(t==="-"||t==="+")return (t==="-"?-1:1)*factor();if(t&&/^[AB]/.test(t))return get(t);if(t&&/^\d/.test(t))return Number(t);throw Error("Expected a number or cell.")}
 function term(){let v=factor();while(token[i]==="*"||token[i]==="/"){let op=token[i++],r=factor();if(op==="/"&&r===0)throw Error("Division by zero.");v=op==="*"?v*r:v/r}return v}
 function expr(){let v=term();while(token[i]==="+"||token[i]==="-"){let op=token[i++],r=term();v=op==="+"?v+r:v-r}return v}
 let result=expr();if(i!==token.length||!Number.isFinite(result))throw Error("Invalid formula.");return result
}
function subnet(ip,p){
 let a=String(ip).trim().split(".");if(a.length!==4||a.some(x=>!/^\d{1,3}$/.test(x)||Number(x)>255))throw Error("Enter a valid IPv4 address.");
 p=Number(p);if(!Number.isInteger(p)||p<0||p>32)throw Error("Prefix must be a whole number from 0 to 32.");
 const x=a.reduce((s,v)=>s*256+Number(v),0),size=2**(32-p),network=Math.floor(x/size)*size,broadcast=network+size-1;
 const toip=x=>[24,16,8,0].map(i=>Math.floor(x/2**i)%256).join(".");
 return {ip:a.map(Number).join("."),p,network:toip(network),broadcast:toip(broadcast),mask:toip(4294967296-size),total:size,hosts:p<=30?size-2:p===31?2:1,first:toip(p<=30?network+1:network),last:toip(p<=30?broadcast-1:broadcast),special:p===31?" /31 point-to-point links can use both addresses (RFC 3021).":p===32?" /32 represents a single host route.":" Ordinary subnet: network and broadcast addresses are excluded from usable host count."}
}
let ip="192.168.10.77",prefix=26,statsInput="10, 12, 12, 14, 90";
const webTasks=[
["Accessible form","Choose the element that associates a visible label with a text field.","<label for=\"email\">Email</label>\n<input id=\"email\" type=\"email\">","<span>Email</span>\n<input id=\"email\">","The label's for attribute matches the input's id."],
["Responsive layout","Choose the layout that can adapt to the viewport.",".grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }",".grid { width: 1440px; }","Flexible grid columns adapt as available width changes."],
["Safe text rendering","Choose the safer way to render user-supplied ordinary text.","output.textContent = userInput;","output.innerHTML = userInput;","textContent does not interpret untrusted markup."]
];
let webIndex=0;
const labList=[["python","Python trace trainer"],["sql","SQL query builder"],["excel","Spreadsheet formula lab"],["network","IPv4 subnet calculator"],["data","Statistics workbench"],["web","Web code review"]];
function render(){
 let h='<div class="notice">Offline practice workbenches using synthetic inputs. The Python trainer traces authored code snippets, the SQL builder evaluates a limited query model, and the spreadsheet lab supports a defined subset of formulas. These are not full Python, SQL or Excel runtimes.</div><div class="academy-lab-tabs">'+labList.map(([id,label])=>btn(label,"lab-tool",attr("data-tool",id),id===current?"primary":"")).join("")+'</div>';
 if(current==="python"){let [title,code,answer,why]=trace[traceIndex];return h+section(panel("Python trace challenge "+(traceIndex+1)+" / "+trace.length,'<h3>'+e(title)+'</h3><p>Read the code carefully and predict its printed output. No code execution is required.</p><pre>'+e(code)+'</pre>'+form("trace",field(F("output","Predicted output")),"Check output")+(traceResult?'<div class="feedback section">'+e(traceResult)+'</div>':"")+'<div class="actions">'+btn("Previous","trace-prev")+btn("Reveal explanation","trace-reveal")+btn("Next challenge","trace-next","","primary")+'</div>'))}
 if(current==="sql"){let t=sqlTasks[task];return h+section('<div class="academy-split">'+panel("Fictional expenses table",tbl(["ID","Category","Store","Amount (CAD)"],rows.map(r=>[r.id,r.category,r.store,fmt(r.amount,2)])))+panel("Query challenge "+(task+1)+" / "+sqlTasks.length,'<h3>'+e(t[0])+'</h3>'+form("sql",field(F("category","Category","select",["All","Groceries","Transport","Education"],sql.category))+field(F("min","Minimum amount (optional)","number",[],sql.min))+field(F("aggregate","Select / aggregate","select",["Rows","SUM","COUNT","AVG"],sql.aggregate))+field(F("group","Group by","select",["None","category","store"],sql.group))+field(F("order","Row ordering","select",["ID ascending","Amount ascending","Amount descending"],sql.order)),"Run query")+'<div class="actions">'+btn("Show suggested settings","sql-hint")+btn("Next challenge","sql-next")+'</div>')+'</div>')+(sqlResult?section(panel("Query and result",'<pre>'+e(sqlResult.query)+'</pre>'+tbl(sqlResult.headers,sqlResult.values)+'<div class="feedback '+(sqlResult.matched?"good":"bad")+' section">'+(sqlResult.matched?"Correct result for this challenge.":"Result differs from the challenge target. Try another filter or aggregation.")+'</div>')):"")}
 if(current==="excel"){let t=sheetTasks[sheetIndex];return h+section('<div class="academy-split">'+panel("Practice worksheet",tbl(["Row","A","B"],[1,2,3,4,5].map(i=>[i,cells["A"+i],cells["B"+i]]))+'<p class="small section">Supported: SUM, AVERAGE, MIN, MAX and COUNT with one range; arithmetic with A1:B5 references and parentheses.</p>')+panel("Formula challenge "+(sheetIndex+1)+" / "+sheetTasks.length,'<h3>'+e(t[0])+'</h3>'+form("formula",field(F("formula","Formula","text",[],formula)),"Evaluate formula")+(formulaResult?'<div class="feedback section">'+e(formulaResult)+'</div>':"")+'<div class="actions">'+btn("Show formula","formula-hint")+btn("Next challenge","formula-next")+'</div>')+'</div>')}
 if(current==="network"){return h+section(panel("IPv4 subnet calculator",'<p>Enter an IPv4 address and CIDR prefix. Compare your manual calculation to the derived network, mask, broadcast and host capacity.</p>'+form("subnet",field(F("ip","IPv4 address","text",[],ip))+field(F("prefix","CIDR prefix","number",[],prefix)),"Calculate")))+(subnetResult?section(grid(...[["Network",subnetResult.network],["Subnet mask",subnetResult.mask],["Broadcast / last address",subnetResult.broadcast],["Total addresses",fmt(subnetResult.total,0)],["Usable / assigned addresses",fmt(subnetResult.hosts,0)],["First / last usable",subnetResult.first+" – "+subnetResult.last]].map(([l,v])=>S.metric(l,v))))+section(panel("How it works",'<p>32 − '+subnetResult.p+' = '+(32-subnetResult.p)+' host bits. 2 raised to that power gives '+fmt(subnetResult.total,0)+' total addresses.'+e(subnetResult.special)+'</p>')):"")}
 if(current==="data"){return h+section(panel("Descriptive statistics",'<p>Use comma-separated fictional numeric observations. Compare mean, median, range and count. Try adding an outlier to see which measures change.</p>'+form("stats",field(F("values","Numeric observations","text",[],statsInput)),"Analyze sample")+(statsResult?'<div class="feedback section">'+e(statsResult)+'</div>':"")))}
 let t=webTasks[webIndex];return h+section(panel("Code review challenge "+(webIndex+1)+" / "+webTasks.length,'<h3>'+e(t[0])+'</h3><p>'+e(t[1])+'</p><div class="two">'+[t[2],t[3]].map((v,i)=>'<div><pre>'+e(v)+'</pre>'+btn("Choose this version","web-choose",attr("data-choice",i),"primary")+'</div>').join("")+'</div>'+(webResult?'<div class="feedback section">'+e(webResult)+'</div>':"")+'<div class="actions">'+btn("Next challenge","web-next")+'<a class="btn" href="../dev/">Open Developer Studio for real HTML/CSS/JS practice</a></div>'))
}
function action(a,b){if(a==="lab-tool"){if(labList.some(([k])=>k===b.dataset.tool))current=b.dataset.tool}
 else if(a==="trace-prev"||a==="trace-next"){traceIndex=(traceIndex+(a==="trace-next"?1:trace.length-1))%trace.length;traceResult=""}
 else if(a==="trace-reveal")traceResult="Expected output: "+trace[traceIndex][2]+". "+trace[traceIndex][3];
 else if(a==="sql-next"){task=(task+1)%sqlTasks.length;sqlResult=null;sql={category:"All",min:"",aggregate:"Rows",group:"None",order:"ID ascending"}}
 else if(a==="sql-hint"){sql={...sqlTasks[task][1],order:"ID ascending"};say("Suggested query settings filled in. Run the query.")}
 else if(a==="formula-next"){sheetIndex=(sheetIndex+1)%sheetTasks.length;formula="";formulaResult=""}
 else if(a==="formula-hint"){formula=sheetTasks[sheetIndex][1];say("Suggested formula filled in. Evaluate it.")}
 else if(a==="web-next"){webIndex=(webIndex+1)%webTasks.length;webResult=""}
 else if(a==="web-choose"){webResult=(Number(b.dataset.choice)===0?"Correct. ":"Not quite. ")+webTasks[webIndex][4]}
 else return false;
 return true
}
function submit(k,v){
 try{
 if(k==="trace"){let t=trace[traceIndex];traceResult=exact(v.output,t[2])?"Correct. "+t[3]:"Not quite. Try tracing each step, or reveal the explanation."}
 else if(k==="sql")sqlResult=sqlRun(v);
 else if(k==="formula"){formula=v.formula;let r=calculateFormula(formula);formulaResult="Result: "+fmt(r,4)+(Math.abs(r-sheetTasks[sheetIndex][2])<1e-9?" — Correct for this challenge.":" — Try again for the requested result.")}
 else if(k==="subnet"){ip=v.ip;prefix=v.prefix;subnetResult=subnet(ip,prefix)}
 else if(k==="stats"){statsInput=v.values;let parts=String(v.values).split(",").map(s=>s.trim());if(!parts.length||parts.length>1000||parts.some(s=>!s||!Number.isFinite(Number(s))))throw Error("Enter 1–1000 valid comma-separated numbers.");let a=parts.map(Number).sort((a,b)=>a-b),mid=Math.floor(a.length/2);statsResult="Count: "+a.length+" · Mean: "+fmt(a.reduce((s,x)=>s+x,0)/a.length,3)+" · Median: "+fmt(a.length%2?a[mid]:(a[mid-1]+a[mid])/2,3)+" · Range: "+fmt(a.at(-1)-a[0],3)+" · Min: "+fmt(a[0],3)+" · Max: "+fmt(a.at(-1),3)}
 else return false;
 }catch(err){say(err.message);if(k==="subnet")subnetResult=null;if(k==="formula")formulaResult=err.message;if(k==="sql")sqlResult=null}
 return true
}
return {render,action,submit,calculateFormula,subnet,sqlRun};
})();
