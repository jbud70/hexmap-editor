const icons = {
  plus:"M12 5v14M5 12h14", minus:"M5 12h14", x:"m6 6 12 12M6 18 18 6", down:"m6 9 6 6 6-6", up:"m6 15 6-6 6 6",
  folder:"M3 17V6q0-2 2-2h5l3 3h6q2 0 2 2v2M3 18l2-7h17l-2 8q-.3 1-2 1H5q-2 0-2-2Z",
  save:"M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM8 3v6h7V3M7 21v-8h10v8",
  checkCloud:"M7 18H6a5 5 0 0 1-.8-9.9A7 7 0 0 1 18.6 9a4.6 4.6 0 0 1-.6 9h-1M8.5 13.5l2.5 2.6 4.5-5",
  download:"M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4",
  panel:"M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16",
  hex:"M12 2 21 7v10l-9 5-9-5V7Z", layers:"m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  right:"M21 10a9 9 0 1 0-2 8M21 4v6h-6", left:"M3 10a9 9 0 1 1 2 8M3 4v6h6",
  brush:"M9 13 18 3q1.5-1.5 3 0t0 3l-10 9M2 21c3-2 1-5 4-7a3.3 3.3 0 1 1 4.4 4.9C8 21.7 4.3 21 2 21Z",
  erase:"M4 17q-2-2 0-4L14 3q1-1 2 0l5 5q1 1 0 2L11 21H8Zm4-8 8 8m-6 4h11",
  fill:"m3 12 9-9 8 8-9 9q-1 1-2 0l-6-6q-1-1 0-2ZM6 2l7 7M4 12h15m1 3s-4 5 0 6q4-1 0-6Z",
  pick:"m14 7 4-4a2.2 2.2 0 1 1 3 3l-4 4m-5-5 7 7m-6-6-9 9v3l-2 3 4-1h3l9-9",
  text:"M5 8V4h14v4M12 4v16m-4 0h8",
  pan:"M7.5 12V5.5a1.7 1.7 0 1 1 3.4 0v5.1-7a1.7 1.7 0 1 1 3.4 0v7-5.4a1.7 1.7 0 1 1 3.4 0V11 8a1.7 1.7 0 1 1 3.4 0v6c0 5-3 8-8 8-3.4 0-5.1-1.6-6.9-4L2 12a1.9 1.9 0 0 1 3-2l2.5 3Z",
  undo:"m9 14-6-5 6-5M3 9h11c5 0 7 3 7 6s-2 5-6 5h-3",
  redo:"m15 14 6-5-6-5m6 5H10c-5 0-7 3-7 6s2 5 6 5h3",
  fit:"M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5",
  grid:"M8 5h8l4 7-4 7H8l-4-7Zm0 0L6 2m10 3 2-3M4 12H1m19 0h3M8 19l-2 3m10-3 2 3",
  map:"m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3Zm6-3v15m8-12v15",
  cross:"M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v6m0 10v6M1 12h6m10 0h6",
  keyboard:"M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
  pen:"M4 15 16 3c2-2 7 3 5 5L9 20l-6 1Zm9-9 5 5"
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
}
document.querySelectorAll("i[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
