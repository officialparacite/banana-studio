// Chapter 09, second half (09.05 to 09.07). Run through ch09.js, not on its own.
'use strict';

module.exports = ({ kit, done, GROUP, STATUS }) => {
  // 09.05 Ask to confirm, with its two outcomes.
  {
    const p = kit.page({
      file: 'factory-09-05-ask-to-confirm',
      title: '09.05 · Ask to confirm',
      group: GROUP,
      description: 'Press Empty the basket: a question comes up. OK empties it, Cancel leaves it as it is.',
      note: 'Chapter 9, Doing things. Go inside the button. Three components in a row: a first Put into a part says the question was asked, Ask to confirm asks, and a second Put into a part runs from its "done" dot. Try both answers: after OK the second one runs, after Cancel nothing after the question runs.',
    });
    kit.card(p, {
      title: 'Ask to confirm: OK goes on, Cancel ends it.',
      for: 'a last question before something that is hard to take back.',
      in: 'a question, typed or wired.',
      out: '"done" fires after OK. After Cancel nothing more runs.',
      when: 'a step deletes, sends or changes something, not before harmless steps.',
    });
    kit.part(p, { id: 'empty', type: 'button', text: 'Empty the basket', note: 'Go inside: the question sits between two Put into a part components.', x: 0, y: 0, w: 10 });
    kit.part(p, { id: 'basket', type: 'label', text: 'Basket: 3 bananas.', look: { size: 18, bold: true }, note: 'Shows which outcome happened: asked only (Cancel), or emptied (OK).', x: 0, y: 2, w: 30 });
    kit.part(p, { ...STATUS, note: 'Lists what ran. After Cancel it shows where things ended.', x: 0, y: 4 });
    kit.inside(p, 'empty', ({ add, wire, SELF }) => {
      const asked = add('set', { target: 'basket', value: 'Basket: 3 bananas. You were asked, nothing changed.', note: 'Runs before the question, so the label shows this if you press Cancel.' }, 320, 80);
      const ask = add('confirm', { text: 'Empty the basket? This takes out all 3 bananas.', note: 'Asks OK or Cancel. Only OK lets "done" fire.' }, 600, 80);
      const emptied = add('set', { target: 'basket', value: 'Basket: empty. You pressed OK.', note: 'Runs only after OK: the outcome that goes on.' }, 880, 80);
      wire([SELF, 'clicked'], [asked, 'run']);
      wire([asked, 'done'], [ask, 'run']);
      wire([ask, 'done'], [emptied, 'run']);
    });
    done(p);
  }

  // 09.06 Wait between two actions.
  {
    const p = kit.page({
      file: 'factory-09-06-wait-between-two-actions',
      title: '09.06 · Wait between two actions',
      group: GROUP,
      description: 'Press Start: the label says "Steeping", and 3 seconds later it says "Ready".',
      note: 'Chapter 9, Doing things. Go inside the button. Wait sits between two Put into a part components and holds the second one back. Its Seconds is pinned as "Seconds to wait": select the button and change it from outside.',
    });
    kit.card(p, {
      title: 'Wait: a pause between two actions.',
      for: 'letting some time pass before the next component runs.',
      in: 'a number of seconds, typed.',
      out: '"done" fires when the time is up.',
      when: 'a message should stay a moment, not to wait for a call (a call\'s "done" already waits).',
    });
    kit.part(p, { id: 'start', type: 'button', text: 'Start', style: 'primary', note: 'Go inside: Put into a part, Wait, Put into a part. The pin "Seconds to wait" shows outside.', x: 0, y: 0, w: 6 });
    kit.part(p, { id: 'tea', type: 'label', text: 'Press Start.', look: { size: 18, bold: true }, note: 'Gets the first text at once and the second after the wait.', x: 0, y: 2, w: 30 });
    kit.part(p, { ...STATUS, note: 'Lists what ran and any error.', x: 0, y: 4 });
    kit.inside(p, 'start', ({ add, wire, pin, SELF }) => {
      const first = add('set', { target: 'tea', value: 'Steeping the tea ...', note: 'The first action: runs at once.' }, 320, 80);
      const wait = add('wait', { seconds: 3, note: 'Holds the next component back for 3 seconds.' }, 600, 80);
      const second = add('set', { target: 'tea', value: 'The tea is ready.', note: 'The second action: runs when the wait is over.' }, 880, 80);
      wire([SELF, 'clicked'], [first, 'run']);
      wire([first, 'done'], [wait, 'run']);
      wire([wait, 'done'], [second, 'run']);
      pin(wait, 'seconds', 'Seconds to wait');
    });
    done(p);
  }

  // 09.07 Remember a value and use it later.
  {
    const p = kit.page({
      file: 'factory-09-07-remember-a-value',
      title: '09.07 · Remember a value',
      group: GROUP,
      description: 'Press Order, then change the box within 4 seconds: the first label keeps what you ordered, the second follows the box.',
      note: 'Chapter 9, Doing things. Go inside the button. Remember takes the box\'s value at the moment you press. After a Wait, two Put into a part components run: one wired from Remember\'s "value" dot, one wired straight from the box. Change the box during the wait and the two labels differ.',
    });
    kit.card(p, {
      title: 'Remember: keep a value as it is now, for later.',
      for: 'holding a value still while the thing it came from changes.',
      in: 'a value. Here: the text box, at the moment of the press.',
      out: 'its "value" dot gives the kept value to what comes after.',
      when: 'a later component needs the value as it was, not when the newest value is what you want.',
    });
    kit.part(p, { id: 'drink', type: 'textbox', value: 'Tea', placeholder: 'A drink', remember: false, note: 'Press Order, then type another drink here before 4 seconds pass.', x: 0, y: 0, w: 16 });
    kit.part(p, { id: 'order', type: 'button', text: 'Order', style: 'primary', note: 'Go inside: Remember, Wait, then two Put into a part components.', x: 17, y: 0, w: 6 });
    kit.part(p, { id: 'ordered', type: 'label', text: 'You ordered: ...', look: { size: 18, bold: true }, note: 'Gets the remembered value: the drink as it was when you pressed.', x: 0, y: 2, w: 30 });
    kit.part(p, { id: 'now', type: 'label', text: 'The box says now: ...', note: 'Gets the box\'s value after the wait: the drink as it is now.', x: 0, y: 4, w: 30 });
    kit.part(p, { ...STATUS, note: 'Lists what ran and any error.', x: 0, y: 6 });
    kit.inside(p, 'order', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'drink', note: 'The text box "drink". Read when a component that uses it runs.' }, 40, 240);
      const keep = add('keep', { name: 'keptDrink', note: 'Keeps the drink as it is at the press, under the name "keptDrink".' }, 320, 80);
      const wait = add('wait', { seconds: 4, note: 'Four seconds to change the box.' }, 600, 80);
      const then = add('set', { target: 'ordered', value: 'You ordered: ', note: 'Uses the remembered value, later: the drink from before the wait.' }, 880, 80);
      const live = add('set', { target: 'now', value: 'The box says now: ', note: 'Uses the box itself: the drink as it is after the wait.' }, 1160, 80);
      wire([SELF, 'clicked'], [keep, 'run']);
      wire([keep, 'done'], [wait, 'run']);
      wire([wait, 'done'], [then, 'run']);
      wire([then, 'done'], [live, 'run']);
      wire([box, 'value'], [keep, 'value']);
      wire([keep, 'value'], [then, 'value'], { at: 'You ordered: '.length });
      wire([box, 'value'], [live, 'value'], { at: 'The box says now: '.length });
    });
    done(p);
  }
};
