const range = document.getElementById('pain-range');
const update = () => {
  const n = +range.value;
  document.getElementById('pain-value').textContent = n;
  document.getElementById('pain-label').textContent = n === 0 ? 'لا ألم' : n < 4 ? 'ألم خفيف' : n < 7 ? 'ألم متوسط' : 'ألم شديد';
};
range.addEventListener('input', update);
update();
