import { all, board, book, count, counter, move, result, succeeds, type AdventureBook } from './harbor';

/** Short print of the two-board story. Keep saved runs readable when the full adventure ships. */
export function prologue(): AdventureBook {
  const checked = () => counter('checked');
  const handoff = (name: string) => all(succeeds('crossing'), count('crossing', name));
  return book('lantern-v1', '末班渡船点灯之前，阿苇递来一盏进了水的信号灯。该给船，还是给等在雨里的孩子？', {
    title: '雾津 · 船灯', longTermGoal: '决定北岸最后一盏灯照向谁',
    publicPitch: '末班船只等一盏灯。孩子却没带伞，在雨里看不清回家的路。',
    gmPremise: '一盏灯无法同时照亮两个方向。', tone: '写实',
  }, [
    ['lamp', '看一看灯芯能不能撑过这一夜。', board('一盏湿灯',
      '阿苇把末班船的信号灯递给你。雨从灯罩里淌出来，孩子站在泥路口，正等一束光。',
      '赶时间，可以冒险检查；肯多等一会儿，就能换上新灯芯。', [
        move('wick', '借闪电看灯芯', '看不清会错过点灯时刻，但你仍能决定灯照向哪边。',
          result('闪电照亮灯罩。你剪去焦黑的灯芯，火苗稳住了。', checked(), counter('bright')), {
            failure: result('亮光转瞬即逝。你没看清灯芯，点灯的钟声已经过去。', checked(), counter('late')),
            severe: result('雨点落上灯芯，火苗只剩一点红。钟声过去，你只能护住这点光。', checked(), counter('late')),
          }),
        move('replace', '花时间换上新灯芯', '多等二十分钟，渡船会迟到。',
          result('新灯芯燃得很稳，岸上的人已在雨中多等了二十分钟。', checked(), counter('late'),
            { template: 'clock_advance', minutes: 20 })),
      ]), count('lamp','checked')],
    ['crossing', '你要让谁先看清脚下的路？', board('两个方向',
      '阿苇看着码头，又看向北岸那条泥路。她只有一双手，提灯往哪儿走？',
      '决定灯的去处，这一夜就此落定。', [
        move('pier', '把灯挂到码头', '船能靠岸，孩子得等天亮。',
          result('灯火映上跳板，渡船靠了岸。孩子缩回棚里，等天亮。', counter('pier'))),
        move('path', '给孩子照路', '孩子能回家，船只能明早再靠岸。',
          result('泥路上多了一串小脚印。渡船没有见到灯，停在江心过夜。', counter('path'))),
      ]), { kind: 'any', of: [count('crossing','pier'), count('crossing','path')] }],
  ], [
    { endingId: 'pier', title: '一船灯火', publicDescription: '船靠了岸，孩子留在棚里。', outcomeKind: 'open', condition: handoff('pier') },
    { endingId: 'path', title: '回家的路', publicDescription: '孩子到了家，渡船在江心过夜。', outcomeKind: 'open', condition: handoff('path') },
  ]);
}
