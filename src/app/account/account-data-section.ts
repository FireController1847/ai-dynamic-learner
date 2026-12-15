import { defineComponent, h, ref, computed, watch, useId, type PropType } from 'vue';
import { PopupDialog } from '../../components/dialogs/popup-dialog.ts';
import { Icon } from '../../components/icon.ts';
import { accountApiRequest } from './auth-provider.ts';
import type { AccountSessionController } from './auth-session.ts';
import type { CloudSyncController } from '../sync/cloud-sync.ts';

export const AccountDataSection = defineComponent({
  name: 'AccountDataSection',
  props: {
    session: {type:Object as PropType<AccountSessionController>,required:true},
    cloudSync: {type:Object as PropType<CloudSyncController>,required:true},
  },
  setup(props) {
    const headingId=useId();
    const fieldId=useId();
    const choice=ref<'account'|'data'|null>(null);
    const method=ref<'email'|'password'>('email');
    const secret=ref('');
    const sent=ref(false);
    const busy=ref(false);
    const error=ref('');
    const notice=ref('');
    const account=computed(()=>props.session.state.value.status==='authenticated'?props.session.state.value.account:null);
    const emailAvailable=computed(()=>!!account.value?.email&&props.session.capabilities.value.email);
    const passwordAvailable=computed(()=>account.value?.providerId==='email');
    const unavailable=computed(()=>busy.value||props.session.busy.value||props.cloudSync.settingsBusy.value||
      !props.cloudSync.online.value||['loading','checking','syncing'].includes(props.cloudSync.status.value));
    function close() {
      if(busy.value)return;
      choice.value=null; secret.value=''; sent.value=false; error.value='';
    }
    watch(()=>account.value?.id,()=>{choice.value=null;secret.value='';sent.value=false;error.value='';notice.value='';});
    function open(kind:'account'|'data') {
      if(unavailable.value)return;
      notice.value=''; error.value=''; secret.value=''; sent.value=false;
      method.value=emailAvailable.value?'email':'password';
      choice.value=kind;
    }
    async function sendCode() {
      const id=account.value?.id;
      if(!id||busy.value)return;
      busy.value=true;error.value='';secret.value='';sent.value=false;
      try {
        const result=await accountApiRequest<{sent:boolean}>('/v1/account/delete-code',{accountId:id});
        if(result.sent!==true)throw new Error('Confirmation email could not be sent.');
        if(account.value?.id===id)sent.value=true;
      } catch(cause) {error.value=cause instanceof Error?cause.message:'Could not send confirmation email.';}
      finally{busy.value=false;}
    }
    async function confirm(event:Event) {
      event.preventDefault();
      const kind=choice.value;
      if(!kind||unavailable.value)return;
      busy.value=true;error.value='';
      const proof=kind==='account'?(method.value==='email'?{method:'email',code:secret.value.trim()}:{method:'password',password:secret.value}):{};
      secret.value='';
      try{
        await props.cloudSync.eraseAccountData(kind,proof);
        choice.value=null;
        if(kind==='data')notice.value='Workspace data deleted from the cloud and this device. Automatic synchronization is off.';
      }catch(cause){error.value=cause instanceof Error?cause.message:'Deletion could not be completed.';}
      finally{busy.value=false;}
    }
    async function download(){
      busy.value=true;error.value='';notice.value='';
      try{await props.cloudSync.downloadLocal();notice.value='Workspace backup download started.';}
      catch(cause){error.value=cause instanceof Error?cause.message:'Backup download failed.';}
      finally{busy.value=false;}
    }
    return ()=>h('section',{class:'profile-identities profile-account-data','aria-label':'Account and data'},[
      h('h3','Account and data'),
      h('div',{class:'profile-data-row'},[
        h('div',{class:'profile-sync-preference-copy'},[
          h('span',{class:'profile-field-hint'},'To request a copy of your learning data, download your workspace backup. It contains the same learning data stored in this device’s workspace; synchronize first if you need the latest cloud changes.'),
        ]),
        h('button',{type:'button',class:'quiet-button',disabled:busy.value,onClick:()=>{void download();}},[h(Icon,{name:'download'}),'Download workspace backup']),
      ]),
      h('div',{class:'profile-data-row'},[
        h('div',{class:'profile-sync-preference-copy'},[h('strong','Delete data'),h('span',{class:'profile-field-hint'},'Delete cloud workspace data and this device’s workspace while keeping your account and profile.')]),
        h('button',{type:'button',class:'quiet-button delete-button',disabled:unavailable.value,onClick:()=>open('data')},'Delete data'),
      ]),
      h('div',{class:'profile-data-row'},[
        h('div',{class:'profile-sync-preference-copy'},[h('strong','Delete account'),h('span',{class:'profile-field-hint'},'Permanently remove your account, profile and cloud data. Device-local workspaces remain available.')]),
        h('button',{type:'button',class:'quiet-button delete-button',disabled:unavailable.value,onClick:()=>open('account')},'Delete account'),
      ]),
      notice.value?h('p',{role:'status',class:'profile-feedback'},notice.value):null,
      !choice.value&&error.value?h('p',{role:'alert',class:'profile-error'},error.value):null,
      choice.value?h(PopupDialog,{title:choice.value==='account'?'Delete account?':'Delete workspace data?',headingId,width:480,onClose:close},{
        default:()=>h('form',{class:'profile-delete-form',onSubmit:(event:Event)=>{void confirm(event);}},[
          h('p',choice.value==='account'
            ?'This permanently deletes your account, profile, credentials and all cloud workspace data, and signs you out on every device. Local workspaces and downloaded backups are not deleted.'
            :'This permanently deletes your cloud workspace and this device’s workspace. Automatic sync is disabled and other sessions are signed out. Other devices and backups may still contain copies. Your account and profile remain.'),
          h('p',{class:'profile-field-hint'},'This cannot be undone. You can cancel and download a backup first.'),
          choice.value==='account'?[
            emailAvailable.value&&passwordAvailable.value?h('div',{class:'profile-form-actions'},[
              h('button',{type:'button',class:'quiet-button',disabled:busy.value,'aria-pressed':method.value==='email',onClick:()=>{method.value='email';secret.value='';error.value='';}},'Confirm by email'),
              h('button',{type:'button',class:'quiet-button',disabled:busy.value,'aria-pressed':method.value==='password',onClick:()=>{method.value='password';secret.value='';error.value='';}},'Use password'),
            ]):null,
            method.value==='email'&&emailAvailable.value?[
              h('p',{class:'profile-field-hint'},'Send a confirmation code to your account email. It expires in 15 minutes.'),
              h('button',{type:'button',class:'quiet-button',disabled:busy.value,onClick:()=>{void sendCode();}},sent.value?'Resend code':'Send confirmation email'),
              sent.value?h('p',{role:'status',class:'profile-feedback'},'Code sent. In local development, check the Worker terminal.'):null,
            ]:null,
            method.value==='password'&&!passwordAvailable.value?h('p',{class:'profile-error'},'No email confirmation or password is available for this account. Contact support to request deletion.'):null,
            ((method.value==='email'&&sent.value)||(method.value==='password'&&passwordAvailable.value))?h('div',{class:'profile-field'},[
              h('label',{for:fieldId},method.value==='email'?'Confirmation code':'Current password'),
              h('input',{id:fieldId,type:method.value==='password'?'password':'text',autocomplete:method.value==='password'?'current-password':'one-time-code',
                maxlength:method.value==='password'?256:120,required:true,value:secret.value,disabled:busy.value,
                onInput:(event:Event)=>{if(event.target instanceof HTMLInputElement)secret.value=event.target.value;}}),
            ]):null,
          ]:null,
          error.value?h('p',{role:'alert',class:'profile-error'},error.value):null,
          h('div',{class:'profile-form-actions profile-delete-actions'},[
            h('button',{type:'button',class:'delete-cancel-button',disabled:busy.value,onClick:close},'Cancel'),
            h('button',{type:'submit',class:'delete-confirm-button',disabled:unavailable.value||(choice.value==='account'&&(!secret.value.trim()||(method.value==='email'?!sent.value:!passwordAvailable.value)))},
              busy.value?'Working…':choice.value==='account'?'Delete account permanently':'Delete data permanently'),
          ]),
        ])
      }):null,
    ]);
  },
});
