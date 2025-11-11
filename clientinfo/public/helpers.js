const fs = require('fs')
const path = require('path');
const directory = path.join('data', 'config.json')
const dir = path.resolve('data')

const readConfig = () => {
    if (!fs.existsSync(directory) && !fs.existsSync(dir)) {
        fs.mkdirSync(dir);
        fs.writeFileSync(directory, JSON.stringify({server: "http://100.100.155.248:8000"}));
        return null;
    }else{
        var data = JSON.parse(fs.readFileSync(directory, 'utf8'));
        return data;
    }
}

const writeConfig = (data) => {
    let oldData = readConfig();
    let newRaw = JSON.stringify({
        ...oldData,
        ...data
    });
    fs.writeFileSync(directory, newRaw);
}

const init = () => {
    if (!fs.existsSync(directory) && !fs.existsSync(dir)) {
        fs.mkdirSync(dir);
        fs.writeFileSync(directory, JSON.stringify({server: "http://100.100.155.248:8000"}));
        return null;
    }
}
init();

module.exports = {
    writeConfig,
    readConfig
}