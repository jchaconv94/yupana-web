// Abre Khipuy con la invitación. El código va después de "#": nunca llega a ningún servidor.
(function () {
  var btn = document.getElementById('abrir');
  var texto = document.getElementById('texto');
  var hash = location.hash;
  // Volvió aquí porque el celular no tiene Khipuy (Chrome usa la dirección de respaldo del intent).
  if (/sin-app/.test(location.search)) {
    texto.textContent = 'Todavía no tienes Khipuy en este celular. Pídele a quien te invitó que te lo pase o descárgalo de Google Play, y vuelve a tocar el enlace.';
    btn.style.display = 'none';
    return;
  }
  // El código de 6 números (desde el 9 dic 2026): …/unir/#c=482915
  var m = hash.match(/[#&?]c=(\d{6})(?!\d)/);
  if (!m) {
    texto.textContent = /[#&]h=/.test(hash)
      ? 'Este enlace es de antes. Pide que te manden uno nuevo.'
      : 'Este enlace no está completo. Pide que te lo manden otra vez.';
    texto.className = 'bad';
    btn.style.display = 'none';
    return;
  }
  var android = /Android/i.test(navigator.userAgent);
  var url = android
    ? 'intent://unir?c=' + m[1] + '#Intent;scheme=khipuy;package=com.jchaconv.khipuy;S.browser_fallback_url=' +
      encodeURIComponent(location.origin + location.pathname + '?sin-app=1') + ';end'
    : 'khipuy://unir?c=' + m[1];
  btn.href = url;
  if (android) {
    texto.textContent = 'Toca el botón para abrir Khipuy con tu invitación.';
    location.href = url;
  }
  else texto.textContent = 'Abre este enlace en tu celular Android que tiene Khipuy.';
})();
