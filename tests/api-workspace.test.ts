import {describe,it,expect} from 'vitest';
import {allowedWorkspace} from '../src/state/workspace';
describe('可信 ApiFlow 入口',()=>{
 it('A03 只允許明確 HTTPS origin 且不可夾帶帳密',()=>{expect(allowedWorkspace('https://api.company.test/p/1',['https://api.company.test'])).toBe('https://api.company.test/p/1');expect(allowedWorkspace('https://user:pass@api.company.test',['https://api.company.test'])).toBeNull();expect(allowedWorkspace('https://api.company.test.evil.test', ['https://api.company.test'])).toBeNull()});
 it('A03 不允許帶 token 的入口',()=>{expect(allowedWorkspace('https://api.company.test/?access_token=secret',['https://api.company.test'])).toBeNull()});
});
