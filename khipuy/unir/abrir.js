// Abre Khipuy con la invitación. El código va después de "#": nunca llega a ningún servidor.
(function () {
  var m = location.hash.match(/[#&]h=([A-Za-z0-9_-]{20,80})/);
  var btn = document.getElementById('abrir');
  var texto = document.getElementById('texto');
  if (!m) {
    texto.textContent = 'Este enlace no está completo. Pide que te lo manden otra vez.';
    texto.className = 'bad';
    btn.style.display = 'none';
    return;
  }
  var android = /Android/i.test(navigator.userAgent);
  var url = android
    ? 'intent://unir?h=' + m[1] + '#Intent;scheme=khipuy;package=com.jchaconv.khipuy;end'
    : 'khipuy://unir?h=' + m[1];
  btn.href = url;
  if (android) location.href = url;
  else texto.textContent = 'Abre este enlace en tu celular Android que tiene Khipuy.';
})();
