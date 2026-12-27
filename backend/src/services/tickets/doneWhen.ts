// What a person tries to see that a ticket is done, by WCAG criterion.
//
// A ticket that gives only the criterion's number leaves the developer to work
// out which key to press. Each line here is one thing to do and what should
// happen. A criterion with no line of its own gets none: the scan and the
// ticket's own words are then all there is, and a made-up test is worse.
const DONE_WHEN: Record<string, string> = {
  "1.1.1": "A screen reader says what the image shows, or skips it if it is decoration.",
  "1.2.2": "With the sound off and captions on, everything said in the video can be read.",
  "1.3.1": "A screen reader announces each heading, list, table header and field label as what it is.",
  "1.4.1": "In a black and white screenshot, nothing that colour told you is lost.",
  "1.4.3": "The text has a contrast of at least 4.5:1 with what is behind it, or 3:1 if it is large, at rest, under the pointer and on focus.",
  "1.4.4": "At 200% browser zoom all the text is there, and none of it is cut off or covered.",
  "1.4.10": "In a window 320 pixels wide the page reads top to bottom with no sideways scrolling.",
  "1.4.11": "The edge of the control, or its focus outline, has a contrast of at least 3:1 with what is beside it.",
  "2.1.1": "Tab reaches the control, and Enter or Space does what a click does.",
  "2.1.2": "Tab moves on past the last control, or Escape leaves, and the focus goes back to where it was.",
  "2.4.1": "The first press of Tab shows a link to the main content, and Enter moves there.",
  "2.4.2": "The browser tab names this page and no other page of the site.",
  "2.4.3": "Tab moves through the controls in the order the page is read.",
  "2.4.4": "Each link says where it goes when it is read on its own or with its sentence.",
  "2.4.7": "As Tab moves through the page, you can always see which control has the focus.",
  "2.4.11": "As Tab moves through the page, no fixed bar or banner covers the control that has the focus.",
  "3.1.1": "A screen reader reads the page with the pronunciation of its language.",
  "3.2.2": "Choosing or typing in the field opens no page, moves no focus and sends nothing by itself.",
  "3.3.1": "Sending the form empty names each field that is wrong, in words, and a screen reader reads them out.",
  "3.3.2": "Every field has a visible label that says what to enter.",
  "4.1.2": "A screen reader says the control's name, what kind of control it is and whether it is on, open or chosen.",
};

export function doneWhen(criterion: string | null | undefined): string | undefined {
  return criterion ? DONE_WHEN[criterion] : undefined;
}
