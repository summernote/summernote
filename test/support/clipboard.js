/**
 * What applications put on the clipboard as text/html.
 *
 * These are not recorded. They are written by hand after the HTML that Office
 * and Google Docs are known to write: unquoted attributes, lines broken inside
 * of tags and text, conditional comments, and lists as paragraphs.
 */

const wordStyles = `<style>
<!--
 /* Font Definitions */
 @font-face
	{font-family:Calibri;
	panose-1:2 15 5 2 2 2 4 3 2 4;}
 /* Style Definitions */
 p.MsoNormal, li.MsoNormal, div.MsoNormal
	{mso-style-unhide:no;
	margin:0cm;
	font-size:12.0pt;
	font-family:"Calibri",sans-serif;
	color:green;}
h1
	{mso-style-priority:9;
	font-size:16.0pt;
	color:#2F5496;
	font-weight:normal;}
@page WordSection1
	{size:612.0pt 792.0pt;}
div.WordSection1
	{page:WordSection1;}
 /* List Definitions */
 @list l0
	{mso-list-id:1;
	mso-list-type:hybrid;}
@list l0:level1
	{mso-level-number-format:bullet;
	mso-level-text:\uF0B7;}
@list l0:level2
	{mso-level-number-format:bullet;
	mso-level-text:o;}
@list l1:level1
	{mso-level-tab-stop:none;}
@list l1:level2
	{mso-level-number-format:alpha-lower;}
-->
</style>`;

const wordItem = (list, marker, text, font = '') => `<p class=MsoListParagraphCxSpMiddle style='margin-left:36.0pt;mso-add-space:
auto;text-indent:-18.0pt;mso-list:${list}'><![if !supportLists]><span lang=EN-US
style='${font}'><span style='mso-list:Ignore'>${marker}<span
style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
</span></span></span><![endif]><span lang=EN-US>${text}<o:p></o:p></span></p>

`;

const wordBody = (image) => `<body lang=EN-US link="#0563C1" vlink="#954F72" style='tab-interval:36.0pt'>
<!--StartFragment-->

<h1><span lang=EN-US>Report title<o:p></o:p></span></h1>

<p class=MsoNormal><span lang=EN-US>Some <b style='mso-bidi-font-weight:normal'>bold</b>, <i>italic</i>, <u>underlined</u>
and <s>struck</s> text, <span style='color:red'>red</span> and <span
style='background:yellow;mso-highlight:yellow'>marked</span>, with a <a
href="https://example.com/a?b=1&amp;c=2"><span style='color:#0563C1'>link</span></a>.<o:p></o:p></span></p>

<p class=MsoNormal><span lang=EN-US><o:p>&nbsp;</o:p></span></p>

<p class=MsoNormal align=center style='text-align:center'><span lang=EN-US>Centered<o:p></o:p></span></p>

${wordItem('l0 level1 lfo1', '\u00b7', 'First bullet', 'font-family:Symbol;mso-fareast-font-family:Symbol')}` +
`${wordItem('l0 level2 lfo1', 'o', 'Nested bullet', 'font-family:"Courier New"')}` +
`${wordItem('l0 level1 lfo1', '\u00b7', 'Second bullet', 'font-family:Symbol')}` +
`<p class=MsoNormal><span lang=EN-US>Between<o:p></o:p></span></p>

${wordItem('l1 level1 lfo2', '1.', 'First number')}` +
`${wordItem('l1 level2 lfo2', 'a.', 'Nested letter')}` +
`${wordItem('l1 level1 lfo2', '2.', 'Second number')}` +
`<p class=MsoNormal><span lang=EN-US>${image}</span></p>

<table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0
 style='border-collapse:collapse;border:none;mso-border-alt:solid windowtext .5pt'>
 <tr style='mso-yfti-irow:0;mso-yfti-firstrow:yes'>
  <td width=400 colspan=2 valign=top style='width:300.0pt;border:solid windowtext 1.0pt;
  background:#D9E2F3;padding:0cm 5.4pt 0cm 5.4pt'>
  <p class=MsoNormal align=center style='text-align:center'><b><span lang=EN-US>Head<o:p></o:p></span></b></p>
  </td>
 </tr>
 <tr style='mso-yfti-irow:1'>
  <td width=200 valign=top style='width:150.0pt;border:solid windowtext 1.0pt'>
  <p class=MsoNormal><span lang=EN-US>A1<o:p></o:p></span></p>
  </td>
  <td width=200 valign=top style='width:150.0pt;border:solid windowtext 1.0pt'>
  <p class=MsoNormal><span lang=EN-US><o:p>&nbsp;</o:p></span></p>
  </td>
 </tr>
</table>

<!--EndFragment-->
</body>

</html>`;

export const wordWindows = `<html xmlns:v="urn:schemas-microsoft-com:vml"
xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns:m="http://schemas.microsoft.com/office/2004/12/omml"
xmlns="http://www.w3.org/TR/REC-html40">

<head>
<meta http-equiv=Content-Type content="text/html; charset=utf-8">
<meta name=ProgId content=Word.Document>
<meta name=Generator content="Microsoft Word 15">
<link rel=File-List href="file:///C:/Users/me/AppData/Local/Temp/msohtmlclip1/01/clip_filelist.xml">
<!--[if gte mso 9]><xml>
 <w:WordDocument>
  <w:View>Normal</w:View>
 </w:WordDocument>
</xml><![endif]-->
${wordStyles}
</head>

${wordBody(`<!--[if gte vml 1]><v:shape id="Picture_x0020_1" type="#_x0000_t75">
 <v:imagedata src="file:///C:/Users/me/AppData/Local/Temp/msohtmlclip1/01/clip_image001.png"/>
</v:shape><![endif]--><![if !vml]><img width=10 height=10
src="file:///C:/Users/me/AppData/Local/Temp/msohtmlclip1/01/clip_image002.png"
v:shapes="Picture_x0020_1"><![endif]>After the picture<o:p></o:p>`)}`;

export const wordMac = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns:m="http://schemas.microsoft.com/office/2004/12/omml"
xmlns="http://www.w3.org/TR/REC-html40">

<head>
<meta name=Generator content="Microsoft Word 15">
${wordStyles}
</head>

${wordBody(`<img width=10 height=10
src="file:////Users/me/Library/Group%20Containers/UBF8T346G9.Office/TemporaryItems/msohtmlclip/clip_image001.png">After the picture<o:p></o:p>`)
    // This one hides the conditional parts from other parsers.
    .split('<![if !supportLists]>').join('<!--[if !supportLists]-->')
    .split('</span></span></span><![endif]>').join('</span></span></span><!--[endif]-->')}`;

/** Both kinds of Word text give this. */
export const wordCleaned = [
  '<h1>Report title</h1>',
  '<p>Some <b>bold</b>, <i>italic</i>, <u>underlined</u> and <s>struck</s> text, <span style="color: red;">red</span> and ',
  '<span style="background-color: yellow;">marked</span>, with a <a href="https://example.com/a?b=1&amp;c=2">link</a>.</p>',
  '<p><br></p>',
  '<p style="text-align: center;">Centered</p>',
  '<ul><li>First bullet<ul><li>Nested bullet</li></ul></li><li>Second bullet</li></ul>',
  '<p>Between</p>',
  '<ol><li>First number<ol type="a"><li>Nested letter</li></ol></li><li>Second number</li></ol>',
  '<p>After the picture</p>',
  '<table border="1" style="border-collapse: collapse;"><tbody>',
  '<tr><td colspan="2" style="background-color: rgb(217, 226, 243); text-align: center;"><b>Head</b></td></tr>',
  '<tr><td>A1</td><td><br></td></tr>',
  '</tbody></table>',
].join('');

export const excel = `<html xmlns:v="urn:schemas-microsoft-com:vml"
xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:x="urn:schemas-microsoft-com:office:excel"
xmlns="http://www.w3.org/TR/REC-html40">

<head>
<meta http-equiv=Content-Type content="text/html; charset=utf-8">
<meta name=ProgId content=Excel.Sheet>
<meta name=Generator content="Microsoft Excel 15">
<style>
<!--table
	{mso-displayed-decimal-separator:"\\.";
	mso-displayed-thousand-separator:"\\,";}
.font5
	{color:red;
	font-size:12.0pt;}
td
	{padding-top:1px;
	color:black;
	font-size:12.0pt;
	font-weight:400;
	text-align:general;
	vertical-align:bottom;
	white-space:nowrap;}
.xl65
	{font-weight:700;
	text-align:center;
	background:yellow;
	mso-pattern:black none;}
.xl66
	{mso-number-format:"\\#\\,\\#\\#0";
	color:#0070C0;}
-->
</style>
</head>

<body link="#0563C1" vlink="#954F72">

<table border=0 cellpadding=0 cellspacing=0 width=174 style='border-collapse:
 collapse;width:130pt'>
<!--StartFragment-->
 <col width=87 span=2 style='width:65pt'>
 <tr height=21 style='height:16.0pt'>
  <td colspan=2 height=21 class=xl65 width=174 style='height:16.0pt;width:130pt'>Sales</td>
 </tr>
 <tr height=21 style='height:16.0pt'>
  <td height=21 style='height:16.0pt'>North <font class="font5">!</font></td>
  <td class=xl66 align=right>1,200</td>
 </tr>
 <![if supportMisalignedColumns]>
 <tr height=0 style='display:none'>
  <td width=87 style='width:65pt'></td>
  <td width=87 style='width:65pt'></td>
 </tr>
 <![endif]>
<!--EndFragment-->
</table>

</body>

</html>`;

export const excelCleaned = '<table><tbody>' +
  '<tr><td colspan="2" style="background-color: yellow; text-align: center;"><b>Sales</b></td></tr>' +
  '<tr><td>North <span style="color: red;">!</span></td><td style="text-align: right;"><span style="color: rgb(0, 112, 192);">1,200</span></td></tr>' +
  '</tbody></table>';

const docsText = (text, style = '') => '<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;' +
  'background-color:transparent;font-weight:400;font-style:normal;font-variant:normal;text-decoration:none;' +
  `vertical-align:baseline;white-space:pre;white-space:pre-wrap;${style}">${text}</span>`;
const docsLine = 'dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"';
const docsItem = (text, type, level) => `<li dir="ltr" style="list-style-type:${type};font-size:11pt;font-family:Arial,sans-serif;` +
  `color:#000000;background-color:transparent;font-weight:400;white-space:pre;" aria-level="${level}">` +
  `<p ${docsLine} role="presentation">${docsText(text)}</p></li>`;

export const googleDocs = `<meta charset='utf-8'><meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-1234-5678-abcdefabcdef">` +
  '<h1 dir="ltr" style="line-height:1.38;margin-top:20pt;margin-bottom:6pt;"><span style="font-size:20pt;font-family:Arial,sans-serif;color:#000000;font-weight:400;white-space:pre-wrap;">Doc title</span></h1>' +
  `<p ${docsLine}>${docsText('Some ')}${docsText('bold', 'font-weight:700;')}${docsText(' and ')}${docsText('both', 'font-weight:700;font-style:italic;')}` +
  `${docsText(', ')}${docsText('old', 'text-decoration:line-through;')}${docsText(', x')}${docsText('<span style="font-size:0.6em;vertical-align:super;">2</span>')}` +
  `${docsText(', two  spaces, ')}<a href="https://example.com/" style="text-decoration:none;">${docsText('link', 'color:#1155cc;text-decoration:underline;')}</a></p>` +
  '<br />' +
  `<p dir="ltr" style="line-height:1.38;text-align:right;margin-top:0pt;margin-bottom:0pt;">${docsText('Red', 'color:#ff0000;')}${docsText(' and marked', 'color:#ff0000;background-color:#ffff00;')}</p>` +
  `<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">${docsItem('One', 'disc', 1)}` +
  `<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">${docsItem('Nested', 'circle', 2)}</ul>${docsItem('Two', 'disc', 1)}</ul>` +
  `<ol style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">${docsItem('Letter', 'lower-alpha', 1)}</ol>` +
  `<p ${docsLine}><span style="border:none;display:inline-block;overflow:hidden;width:10px;height:10px;"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10" style="margin-left:0px;margin-top:0px;" /></span></p>` +
  '<div dir="ltr" style="margin-left:0pt;" align="left"><table style="border:none;border-collapse:collapse;"><colgroup><col width="312" /><col width="312" /></colgroup><tbody>' +
  '<tr style="height:0pt">' + ['A', 'B'].map((text) => '<td style="border-left:solid #000000 1pt;border-right:solid #000000 1pt;border-bottom:solid #000000 1pt;border-top:solid #000000 1pt;vertical-align:top;padding:5pt;overflow:hidden;overflow-wrap:break-word;">' +
  `<p ${docsLine}>${docsText(text)}</p></td>`).join('') + '</tr></tbody></table></div>' +
  '</b><br class="Apple-interchange-newline">';

export const googleDocsCleaned = [
  '<h1>Doc title</h1>',
  '<p>Some <b>bold</b> and <b><i>both</i></b>, <s>old</s>, x<sup>2</sup>, two&nbsp; spaces, <a href="https://example.com/">link</a></p>',
  '<p><br></p>',
  '<p style="text-align: right;"><span style="color: rgb(255, 0, 0);">Red</span>',
  '<span style="color: rgb(255, 0, 0); background-color: rgb(255, 255, 0);"> and marked</span></p>',
  '<ul><li>One<ul><li>Nested</li></ul></li><li>Two</li></ul>',
  '<ol type="a"><li>Letter</li></ol>',
  '<p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10"></p>',
  '<table border="1" style="border-collapse: collapse;"><tbody><tr><td>A</td><td>B</td></tr></tbody></table>',
].join('');

/** A part of a line, without its paragraph */
export const googleDocsText = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-1234-5678-abcdefabcdef">${docsText('some ')}${docsText('words', 'font-weight:700;')}</b>`;

/** What Chromium copies from an article, with the computed styles of its elements */
export const webPage = `<meta charset='utf-8'><h2 class="title" style="box-sizing: border-box; margin: 0px 0px 16px; font-size: 24px; color: rgb(31, 35, 40);">Web title</h2>` +
  '<div class="content" style="box-sizing: border-box; color: rgb(31, 35, 40);"><p style="box-sizing: border-box; margin-top: 0px;">Some <strong style="box-sizing: border-box;">bold</strong> text and ' +
  '<a href="https://example.com/x" class="link" style="box-sizing: border-box;">a link</a>.</p></div>';

const run = 'window.executed=true';

/** Everything that runs a script or styles the page, which any page can put on the clipboard */
export const hostile = `<style>body { outline: 3px solid rgb(1, 2, 3) } .big { font-weight: bold }</style>
<link rel=stylesheet href="data:text/css,body{outline:3px solid rgb(1,2,3)}"><meta http-equiv=refresh content="0;url=javascript:${run}"><base href="https://evil.example/">
<p class=big onclick="${run}" onmouseover="${run}">hostile</p><script>${run}</script>
<p><img src="data:image/png," onerror="${run}"><a href="java&#10;script:${run}">bad</a><a href="data:text/html,<script>${run}</script>">data</a></p>
<svg onload="${run}"><style>body { outline: 3px solid rgb(1, 2, 3) }</style><script>${run}</script><a xlink:href="javascript:${run}"><text>svg</text></a></svg>
<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=data:, onerror=${run}&gt;"></table></mtext></math>
<iframe srcdoc="<script>parent.executed=true</script>"></iframe><iframe src="javascript:parent.executed=true"></iframe>
<form name=body><input name=attributes onfocus="${run}" autofocus></form>
<p style="color:expression(${run})">end</p>`;

/** The same from what claims to be Word */
export const hostileWord = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>${hostile}
<p style="mso-list:l0 level99999 lfo1"><span style="mso-list:Ignore"><img src=data:, onerror="${run}">1.</span>item</p>
<table><tr><td colspan="9999999999" style="background:url(javascript:${run})" onclick="${run}">cell</td></tr></table></body></html>`;
