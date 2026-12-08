# Accessibility

[← README](../README.md) · See also: [Student guide](STUDENT_GUIDE.md) · [Contributing](CONTRIBUTING.md)

Everyone in the batch should be able to use the portal, on any device and with the keyboard or a screen reader. We aim for [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA. It has **not been formally audited**, so we do not claim full conformance.

## What is supported

| | |
| --- | --- |
| Screen sizes | Laid out for phones, tablets, laptops and large monitors. Pages do not scroll sideways; wide tables scroll inside their box. |
| Touch | On touch screens, buttons and list entries are at least 42 px high |
| Dropdowns | The portal's own dropdown (`Select`) is a combo box with a listbox. Arrow keys, Home, End, Enter, Space and Escape work, and it reports which option is active. |
| Dialogs | Marked as dialogs (`aria-modal`); many close with Escape |
| Messages | Error banners announce themselves in the places where they use an alert role. Messages disappear after 7 seconds. |
| Forms | Labels on fields; the password rules update while typing |
| Motion | Animations are switched off when the device asks for reduced motion |
| Zoom | Browser zoom is not blocked |

## Known gaps

- Keyboard focus is not always kept inside an open dialog.
- Messages that disappear after 7 seconds may be too quick for some people.
- Success messages are not always announced to screen readers.
- In some admin tables, opening a record's details by clicking its row works only with a mouse. The buttons at the end of the row work with the keyboard.
- Scroll bars are hidden in places, so it is less obvious that a page continues.
- The PDF and PNG downloads are not tagged for screen readers. The same information is on the pages.
- Colour contrast has not been measured everywhere, including the navy header and the blue links.

## Tell us

If something stops you from using the portal, email **Bhaanugali@gmail.com** with the page, your device and browser, and what happened. If it stops you from making your choices, say so, and the department can help you directly.
