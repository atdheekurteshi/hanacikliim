type Link={href:string;download:string;click:()=>void;remove:()=>void};
export type ExportHost={createUrl:(blob:Blob)=>string;revokeUrl:(url:string)=>void;createLink:()=>Link;append:(link:Link)=>void;defer:(release:()=>void)=>void};
/** Handoff only: browsers cannot confirm a downloaded file was saved or is restorable. */
export function downloadPrivacyExport(text:string,host:ExportHost){
 let url:string|undefined,link:Link|undefined,clicked=false;
 try{url=host.createUrl(new Blob([text],{type:'application/json;charset=utf-8'}));link=host.createLink();link.href=url;link.download='hena-personal-export.json';host.append(link);link.click();clicked=true;}
 finally{try{link?.remove();}finally{if(url){const captured=url;if(clicked){try{host.defer(()=>host.revokeUrl(captured));}catch{host.revokeUrl(captured);throw Error('Eksporti nuk u konfirmua.');}}else host.revokeUrl(captured);}}}
}
