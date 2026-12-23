export type Json = null|boolean|number|string|Json[]|{[key:string]:Json};
export interface Entity {id:string;revision:number;createdAt?:string;updatedAt?:string;state?:string;archivedAt?:string|null;[key:string]:any}
export interface Project extends Entity{name:string;description:string;documentCount:number;requirementCount:number}
export interface ApiWorkspaceEntry {id:string;label:string;url:string;enabled:boolean}
export interface Requirement extends Entity{projectId:string;title:string}
export interface HarborDocument extends Entity{projectId:string|null;requirementId:string|null;title:string;type:string;latestVersionId:string|null;versions?:Version[];latestVersionNumber?:number}
export interface Version extends Entity{documentId:string;number?:number;status:string;sourceFormat?:'html'|'text'|'markdown'|'richtext';baseLatestVersionId:string|null;summary:string;hash:string;originalFilename:string;publishedAt?:string|null}
export interface Warning{code:string;message:string}
export interface ReadingNode{type:string;html?:string;text?:string;level?:number;id?:string;children?:ReadingNode[];ordered?:boolean;reversed?:boolean;listType?:string;value?:number;start?:number;rows?:string[][];headers?:boolean[][];cells?:ReadingNode[][][];cellAttrs?:{colspan?:number;rowspan?:number;colwidth?:number[]}[][];src?:string;alt?:string;language?:string;textAlign?:string;emphasis?:string;marks?:{code?:boolean;bold?:boolean;italic?:boolean;underline?:boolean;strike?:boolean;color?:string;href?:string}}
export interface Analysis{nodes:ReadingNode[];sanitizedHtml:string;headings:{id:string;text:string;level:number}[];warnings:Warning[];complete:boolean;text?:string}
export type VersionContent = Analysis;
export interface Draft{document:HarborDocument;version:Version;analysis:Analysis}
export interface Person extends Entity{name:string;active:boolean}
export interface Page<T>{items:T[];total:number;page:number;pageSize:number}
export interface Config{maxDocumentBytes:number;maxAttachmentBytes:number;allowedApiOrigins:string[];[key:string]:any}
export interface Me{csrfToken:string;accessMode:'open';actorVerified:false;config:Config}
