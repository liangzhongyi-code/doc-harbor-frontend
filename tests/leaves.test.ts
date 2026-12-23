import {describe,it,expect} from 'vitest';
import {leavePayload,leaveForm,leavePeriod} from '../src/state/leaves';

describe('請假日期與台灣時間',()=>{
 it('全天起訖包含最後一天，API結束時間為翌日台灣午夜',()=>{expect(leavePayload({personId:'a',delegatePersonId:'b',allDay:true,start:'2027-01-18',end:'2027-01-22'})).toEqual({personId:'a',delegatePersonId:'b',allDay:true,startAt:'2027-01-17T16:00:00.000Z',endAt:'2027-01-22T16:00:00.000Z'})});
 it('計時假不受執行機器時區影響',()=>{const payload=leavePayload({personId:'a',delegatePersonId:'b',allDay:false,start:'2026-11-20T17:00',end:'2026-11-20T18:00'});expect(payload.startAt).toBe('2026-11-20T09:00:00.000Z');expect(leavePeriod(payload)).toBe('11/20(五) 17:00~18:00')});
 it('編輯全天假正確還原包含結束日',()=>{expect(leaveForm({personId:'a',delegatePersonId:'b',allDay:true,startAt:'2027-01-17T16:00:00Z',endAt:'2027-01-22T16:00:00Z'}).end).toBe('2027-01-22');expect(leavePeriod({allDay:true,startAt:'2027-01-17T16:00:00Z',endAt:'2027-01-22T16:00:00Z'})).toBe('1/18(一) ~ 1/22(五)')});
 it('計時跨日保留兩端日期，跨年包含年份',()=>{expect(leavePeriod({allDay:false,startAt:'2026-12-31T15:00:00Z',endAt:'2027-01-01T02:00:00Z'})).toBe('2026/12/31(四) 23:00 ~ 2027/1/1(五) 10:00')});
 it('拒絕無效日期、自我代理及顛倒期間',()=>{expect(()=>leavePayload({personId:'a',delegatePersonId:'b',allDay:true,start:'2026-02-30',end:'2026-03-01'})).toThrow();expect(()=>leavePayload({personId:'a',delegatePersonId:'a',allDay:false,start:'2026-11-20T17:00',end:'2026-11-20T18:00'})).toThrow();expect(()=>leavePayload({personId:'a',delegatePersonId:'b',allDay:false,start:'2026-11-20T18:00',end:'2026-11-20T17:00'})).toThrow()});
});
