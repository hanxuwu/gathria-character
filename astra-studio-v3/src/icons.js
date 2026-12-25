const data={
 swap:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4 4-4-4 4-4"/>',
 queue:'<path d="M3 5h18M3 11h9M3 17h6"/><path d="M15 11v10l7-5Z" fill="currentColor"/>',
 split:'<rect x="2.6" y="4" width="18.8" height="16" rx="3"/><path d="M12 4v16"/>',
 solo:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="12" cy="10.5" r="2.6"/><path d="M7.5 17q1.3-5 4.5-4t4.5 4"/>',
 kbd:'<rect x="1.5" y="5" width="21" height="14" rx="3"/><path d="M5.6 9h.1m3.2 0H9m3 0h.1m3 0h.1m3.1 0h.1M5.6 12h.1m3.2 0H9m3 0h.1m3 0h.1m3.1 0h.1M8 15.3h8"/>',
 save:'<path d="M12 3v12m-5-5 5 5 5-5M3 15v3q0 3 3 3h12q3 0 3-3v-3"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 rig:'<circle cx="6" cy="16" r="3.5"/><circle cx="16" cy="5" r="2.5"/><circle cx="18" cy="17" r="2"/><path d="m8 13 6-6m2.5.5 1 7.2M9.5 16.3l6.5.5"/>',
 flip:'<path d="M12 3v3m0 4v4m0 4v3M8 6 2 18h6ZM16 6l6 12h-6Z"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 compress:'<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
 close:'<path d="M5 5l14 14M19 5 5 19"/>',
 shirt:'<path d="M8.5 3a3.5 3.5 0 0 0 7 0l5.3 2.1a1.5 1.5 0 0 1 1 1.9l-1.2 4.3-3-1v9.6a1.2 1.2 0 0 1-1.2 1.2H7.6a1.2 1.2 0 0 1-1.2-1.2v-9.6l-3 1L2.2 7a1.5 1.5 0 0 1 1-1.9Z"/>',
 link:'<path d="m10.1 14 3.8-4m-1.8-3 2.3-2.3a4.2 4.2 0 1 1 6 6L18 13m-6.2 4-2.2 2.3a4.2 4.2 0 0 1-6-6L6 11"/>',
 check:'<path stroke-width="2.5" d="M5 12.6 10 17l9-10"/>',
 back:'<path d="M5 5v14"/><path d="M18 5 8 12l10 7Z" fill="currentColor"/>',
 next:'<path d="M19 5v14"/><path d="m6 5 10 7-10 7Z" fill="currentColor"/>',
 pause:'<path d="M8.5 6v12m7-12v12" stroke-width="4"/>',
 play:'<path d="M7 5.4Q7 4 8.5 5l10 6Q20 12 18.5 13l-10 6Q7 20 7 18.6Z" fill="currentColor"/>',
 loop:'<path d="m16 2 3.6 3.5L16 9M19 5.5H8q-5 0-5 6m5 10.5-3.6-3.5L8 15m-3 3.5h11q5 0 5-6"/>',
 pic:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m6 21 10-10 5 5"/>',
 box:'<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
 film:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 4v16M18 4v16M2 9h4m0 6H2m16 0h4m-4-6h4M11 9l4 3-4 3Z"/>',
 idle:'<circle cx="12" cy="4" r="2"/><path d="M9 21l1-7V8m4 0v6l1 7M6.5 14V9.8Q6.5 8 9 8h6q2.5 0 2.5 1.8V14M10 14h4"/>',
 walk:'<circle cx="13.5" cy="4" r="2"/><path d="m5 12 2-3 5-1 3.4 4H19m-7-4-2 6 4 2.3 2 5M10 14 8 18l-4 3"/>',
 run:'<circle cx="16.5" cy="4.6" r="2"/><path d="m5 10 3.5-3L14 9l2 4 5-2m-7-2-4 6 4 1 2 5M10 15l-3 3-5-2M5.3 13H2"/>',
 jump:'<circle cx="11" cy="5.4" r="2"/><path d="m4 6 4.5 5 5-2 5-6M11 10l2 5 4-2 4 3m-8-1-4 4-5-2m0 4H2"/>'
};
export function icon(name){
 return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+data[name]+'</svg>';
}
