// const fs = window.require('fs')
// const path = window.require('path');
// const directory = path.join('data', 'config.json')
// const dir = path.resolve('data')

// export function readConfig(){
//     if (!fs.existsSync(directory) && !fs.existsSync(dir)) {
//         fs.mkdirSync(dir);
//         fs.writeFileSync(directory, JSON.stringify({server: "http://100.100.155.248:8000"}));
//         return null;
//     }else{
//         var data = JSON.parse(fs.readFileSync(directory, 'utf8'));
//         return data;
//     }
// }

// export function writeConfig(data){
//     let oldData = readConfig();
//     let newRaw = JSON.stringify({
//         ...oldData,
//         ...data
//     });
//     fs.writeFileSync(directory, newRaw);
// }