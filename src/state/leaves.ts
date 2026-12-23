export interface LeaveForm {personId:string;delegatePersonId:string;allDay:boolean;start:string;end:string}
const DAY=86400000,TAIPEI=8*3600000;
function local(value:string,allDay:boolean):Date{
 const expression=allDay?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
 if(!expression.test(value))throw new Error('請填寫有效的請假日期與時間。');
 const date=new Date(value+(allDay?'T00:00:00+08:00':':00+08:00'));
 if(!Number.isFinite(date.getTime())||new Date(date.getTime()+TAIPEI).toISOString().slice(0,allDay?10:16)!==value)throw new Error('請填寫有效的請假日期與時間。');
 return date;
}
export function leavePayload(form:LeaveForm){
 if(!form.personId||!form.delegatePersonId||form.personId===form.delegatePersonId)throw new Error('請選擇不同且有效的請假人員與代理人。');
 const start=local(form.start,form.allDay),end=local(form.end,form.allDay);if(form.allDay)end.setTime(end.getTime()+DAY);
 if(start>=end)throw new Error('請假結束時間必須晚於開始時間。');
 return{personId:form.personId,delegatePersonId:form.delegatePersonId,allDay:form.allDay,startAt:start.toISOString(),endAt:end.toISOString()};
}
const localInput=(value:string,dateOnly:boolean)=>{const date=new Date(value);return Number.isFinite(date.getTime())?new Date(date.getTime()+TAIPEI).toISOString().slice(0,dateOnly?10:16):''};
export function leaveForm(record:Record<string,any>):LeaveForm{const end=new Date(record.endAt),endValue=record.allDay&&Number.isFinite(end.getTime())?new Date(end.getTime()-DAY).toISOString():record.endAt;return{personId:record.personId||'',delegatePersonId:record.delegatePersonId||'',allDay:!!record.allDay,start:localInput(record.startAt,!!record.allDay),end:localInput(endValue,!!record.allDay)}}
export function leavePeriod(record:Record<string,any>):string{
 const start=new Date(new Date(record.startAt).getTime()+TAIPEI),end=new Date(new Date(record.endAt).getTime()+TAIPEI-(record.allDay?DAY:0));
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))return '時間資料無效';
 const years=start.getUTCFullYear()!==end.getUTCFullYear(),day=(d:Date)=>(years?d.getUTCFullYear()+'/':'')+(d.getUTCMonth()+1)+'/'+d.getUTCDate()+'('+['日','一','二','三','四','五','六'][d.getUTCDay()]+')',time=(d:Date)=>String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');
 const same=start.toISOString().slice(0,10)===end.toISOString().slice(0,10);
 return record.allDay?(same?day(start):day(start)+' ~ '+day(end)):(same?day(start)+' '+time(start)+'~'+time(end):day(start)+' '+time(start)+' ~ '+day(end)+' '+time(end));
}
const notificationLabels:Record<string,string>={none:'尚無通知事件',waiting_config:'等待通知設定',pending:'等待交給機器人',running:'正在交給機器人',accepted:'機器人已接收（尚未確認貼群）',delivered:'機器人已接收（尚未確認貼群）',pending_attention:'通知需人工處理',expired:'當日摘要已逾期'};
export const notificationLabel=(state:string)=>notificationLabels[state]||'等待通知設定';
