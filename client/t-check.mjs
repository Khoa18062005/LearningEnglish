import { countParagraphs } from './src/features/reading-lists/utils/readingGrader.js';
const lines = ['A.Artificial intelligence','','Many decisions','','If we want','','B.Take the case','','On the other hand','','C.This is just','','Many people','','D.Feelings','','This suggests','','E.Fortunately','','Another solution','','F.Research suggests','','We don’t need'];
console.log(countParagraphs(lines.map(l=>`<p>${l}</p>`).join('')));
