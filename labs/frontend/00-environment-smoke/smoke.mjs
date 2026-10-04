const button = document.querySelector('#check');
const result = document.querySelector('#result');
button.addEventListener('click', async () => {
  button.disabled = true;
  result.textContent = '正在读取同源数据…';
  try {
    const response = await fetch('./health.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    result.textContent = JSON.stringify(data, null, 2);
  } catch (error) {
    result.textContent = `检查失败：${error.message}。请使用HTTP启动，而不是file://。`;
  } finally {
    button.disabled = false;
  }
});
