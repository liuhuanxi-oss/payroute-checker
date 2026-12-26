// Single source of truth: regenerate embedded DATA in index.html from providers.json
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'providers.json'),'utf8'));
const compact=JSON.stringify(data);
const file=path.join(root,'index.html');let s=fs.readFileSync(file,'utf8');
const i=s.indexOf('var DATA='),j=s.indexOf('var lang=',i);
if(i<0||j<0)throw new Error('DATA markers not found');
s=s.slice(0,i)+'var DATA='+compact+';\n'+s.slice(j);
fs.writeFileSync(file,s);console.log('embedded',data.providers.length,'providers');
