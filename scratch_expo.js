const FileSystem = require('expo-file-system');
console.log("Keys: ", Object.keys(FileSystem));
console.log("Paths.document: ", FileSystem.Paths ? FileSystem.Paths.document : 'No Paths');
