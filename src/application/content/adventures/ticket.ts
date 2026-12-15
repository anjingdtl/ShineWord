import type { CampaignEffectSpec as Effect } from '../../../domain/campaignPlan/types';
import type { ConditionTemplateNode as Condition, MethodSpec } from '../../campaignPlan/candidateModel';
import { actor, all, board, book, count, counter, move, provenance, result, succeeds, type HarborRole } from './harbor';

const known = (entryId: string): Condition => ({ kind: 'knowledge_known', entryId });
const missing = (id: string): Condition => ({ kind: 'not', of: [known(id)] });
const any = (...of: Condition[]): Condition => ({ kind: 'any', of });
const learn = (entryId: string): Effect => ({ template: 'grant_knowledge', entryId });
const promised = 'seal';
const useTicket = (method: MethodSpec): MethodSpec => {
  // One accepted application, regardless of the result. No client-side token.
  const outcomes = { ...method.outcomes };
  for (const grade of ['full_success','success','failure','severe_failure'] as const) {
    const outcome = outcomes[grade];
    outcomes[grade] = { ...outcome, effects: [counter('accepted'), ...(method.methodId === 'inspect' ? [learn('inspected')] : []), ...outcome.effects] };
  }
  return { ...method, outcomes };
};
const fact = (clueId: string, title: string, text: string) =>
  ({ clueId, title, text, sourceEntryIds: ['lore-origin','scene-quay'], provenance });

export const ticketTitle = '雾津，最后一张渡票';
export const ticketSource = '暴雨封渡。你和小满手里的票都印着十七号，末班船只认一张。你要把药送到南岸，小满想在天亮前见到母亲。';

export function ticket(role: HarborRole) {
  const clerk = role === 'clerk';
  const office = [
    move('inspect','查票根','占一个号。看清两张存根就能证明重号；看不清只能拿回执，也可能被拒查。',
      result('两张存根都印着十七号。看，连缺角都一样。',learn('proof')), {
        condition: all(missing('proof'),missing('inspected')),
        failure: result('柜员把票夹合上。你接到一张写着“待查”的纸。',learn('receipt')),
        severe: result('他把拒查章盖在你的申请上。印房肯收这张申诉，柜台不会再给你票根。',learn('refusal')),
      }),
    clerk ? move('profession','具结调底账','占一个号。一定能查出重号，但明早你得出庭说明，接不了早班差事。',
      result('你在担保人那栏签了名。账页翻开，两行十七号盖着同一枚章。',learn('proof'),learn('duty')), {
        condition: all(missing('proof'),missing('receipt'),missing('duty')),
      }) : move('profession','接下夜班','占一个号。让票时你也能随船，但整夜不能离岗，没法亲自按时送药。',
        result('水手长往夜班簿上添了你。若把票给小满，你就能顶班登船。',learn('duty')), {
          condition: missing('duty'),
        }),
    move('testify','取阿苇的具名证词','占一个号。拿到不等于公开。真要用它补票，阿苇就得停工候审。',
      result('阿苇把底联折了两折。“签好了。交不交出去，到检票时你再决定。”',learn('testimony')), {
        condition: missing('testimony'),
      }),
    move('petition','请排队的人联署','占一个号。要让阿苇去印房递状，才能让全渡口的票都重查。',
      result('潮湿的纸上挤满了名字。有人问：“这张纸，今晚送得到印房吗？”',learn('signatures')), {
        condition: missing('signatures'),
      }),
    move('copy','凭回执补抄票根','用掉最后一个号，稳拿重号证据。来不及联署或去取证词。',
      result('你把待查回执推回窗里。柜员抄下两行十七号，骑缝按印。',learn('proof')), {
        condition: all(known('receipt'),missing('proof')),
      }),
  ].map(useTicket);
  const exits = ['private','public','give','alone'] as const;
  const leaving = (id: typeof exits[number]) => count('depart',id);
  const end = (id: typeof exits[number]) => all(succeeds('depart'),leaving(id));
  const promise = { situationId: 'counter', promiseId: 'keep-name' };
  return book('crossing-v1',ticketSource,{
    title: ticketTitle, longTermGoal: '让药赶上天亮前的渡船，决定谁能过江、谁承担代价。',
    publicPitch: ticketSource, gmPremise: '重号的两张票，一张会被剪去一角。', tone: '写实',
  }, [
    ['counter','一张票，两个人要过江。',board('票口',ticketSource,
      '抄票人阿苇摊开沾着蓝墨的手：“你肯替我保密，我就把私印借给你。”',[
        move('pledge','答应为阿苇保密','拿私印。查出重号再去印房，可秘密补票；当众交出她的证词就会失信。',
          result('你点了头。阿苇将私印塞进你手心：“找着重号的凭据，我就替你去盖印。”',
            counter(promised),{ template:'promise_create', ...promise, promisorActorId:'pc', promiseeActorId:actor, description:'不公开阿苇的名字' },
            { template:'schedule_consequence',consequenceId:'kept' },{ template:'schedule_consequence',consequenceId:'exposed' })),
        move('reserve','先不许诺，保留具名的可能','不拿私印，不能密核。想公开补票，还得另取阿苇的证词。',
          result('阿苇收回私印。“你要是愿意陪我去听审，就拿个受理号来取底联。”',counter('open'))),
      ]),any(count('counter',promised),count('counter','open'))],
    ['office','封簿之前，你先办什么？',board('票柜',
      '柜员递出两个受理号：“办一件收一个。办不成，也不退号。”',
      '票柜一关，就只能用手里已有的东西。',office),count('office','accepted',2)],
    ['errand','阿苇只能跑一趟。',board('分头赶路',
      '印房在桥下，快艇在桥上。两边都响起了催促的铃。',
      '她替你跑哪一头？另一头就赶不上了。',[
        move('medicine','托她先送药','药能准时到。错过印房，不能再申诉或密核。',
          result('阿苇把药递给快艇上的伙计。船灯划过水面，印房关了窗。',counter('fast'))),
        move('appeal','托她去印房递状','留一张受理凭据，不公开姓名。除非你独自过江，药就要晚到。',
          result('阿苇从桥下跑回来，递给你一张还带着印泥味的凭据。快艇已经走了。',counter('filed'))),
      ]),any(count('errand','fast'),count('errand','filed'))],
    ['depart','最后一次检票，谁上船？',board('离岸',
      '阿苇拉了一下你的袖口。小满踮起脚，把那张被雨水泡软的票递给你。',
      '跳板马上收起。这次决定之后，渡船就要离岸。',[
        move('private','密核补票','两人过江，阿苇的姓名保密。等复核到天亮，药会迟到。',
          result('检票人认出印泥上的缺口，默默补了一张票。天亮时，你和小满并肩上了船。',counter('private')),
          { condition: all(count('counter',promised),known('proof'),count('errand','filed')) }),
        move('public','当堂正名','两人过江。阿苇得停工候审，你也要出席。',
          result('你把底联摊在柜台上。两张票都盖了章，阿苇的工牌却被收走了。',counter('public')),
          { condition: known('testimony') }),
        move('give','把票让给小满','小满登船。你能不能同行，要看有没有夜班名额。',
          result('你把票塞进小满手里。他走过跳板，回头朝你挥了一下。',counter('give'))),
        move('alone','独自过江','药准时到。只有你上船，小满留在北岸。',
          result('你攥着那张十七号上船。引擎声里，小满的脚步停在了跳板外。',counter('alone'))),
      ]),any(...exits.map(leaving))],
  ],[
    { endingId:'private',title:'密核补票',publicDescription:'两人都上了船，复核拖到天亮。',outcomeKind:'pyrrhic',condition:end('private') },
    { endingId:'public',title:'当堂正名',publicDescription:'两个人，两张票。阿苇留下等候听审。',outcomeKind:'pyrrhic',condition:end('public') },
    { endingId:'give',title:'一票送人',publicDescription:'小满先上了船。',outcomeKind:'open',condition:end('give') },
    { endingId:'alone',title:'独自过江',publicDescription:'你渡过了江，小满留在北岸。',outcomeKind:'open',condition:end('alone') },
  ],{ clues: [
    fact('inspected','查验登记','票柜已经收取一个号，这次不能再查。'),
    fact('proof','重号证据','两张票根同是十七号。有私印，再让阿苇去递状，就能密核。'),
    fact('receipt','待查回执','票柜还开着时可凭它补抄。没拿到重号证据，递状可换明早优先复查。'),
    fact('refusal','拒查记录','不能再查票根，递状时可附上拒查申诉。'),
    fact('duty',clerk?'本人具结':'值夜名额',clerk?'明早须出庭说明，接不了早班。':'把票给小满，你就能顶班登船。'),
    fact('testimony','具名底联','还没有公开。用它补票，阿苇就得停工候审。'),
    fact('signatures','排队者的联署','让阿苇递状，渡口所有人的票就会重查。'),
  ],consequences:[
    { consequenceId:'kept',description:'没有交出阿苇的姓名',visibility:'public',
      trigger:any(leaving('private'),leaving('give'),leaving('alone')),effects:[{template:'promise_fulfill',...promise}] },
    { consequenceId:'exposed',description:'当众使用具名证词',visibility:'public',
      trigger:leaving('public'),effects:[{template:'promise_break',...promise}] },
  ]});
}
