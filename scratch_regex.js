const p1 = 'file:///data/user/0/com.app/files/local_vector_index.bin';
console.log("Original: " + p1);
console.log("Replaced 'file://': " + p1.replace('file://', ''));
console.log("Replaced /^file:\\/\\//: " + p1.replace(/^file:\/\//, ''));
console.log("Replaced /^file:\\/\\/\\//: " + p1.replace(/^file:\/\/\//, ''));
