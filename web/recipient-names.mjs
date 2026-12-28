// The names behind a teacher's current recipient choice. A search or a later page
// replaces the visible list, so the send screens keep every loaded name and show the
// chosen ones beside the send button. Display only: the send payload uses the ids.
export function recipientNames() {
  const names = new Map();
  return {
    add(roster) { for (const pupil of roster) names.set(pupil.enrollmentId, pupil.studentName); },
    show(node, chosen, visible) {
      if (!node) return;
      const listed = visible ? [...chosen].map(id => names.get(id)).filter(Boolean) : [];
      node.hidden = !listed.length;
      node.textContent = listed.length ? 'Ընտրվածներ՝ ' + listed.join(', ') : '';
    },
  };
}
