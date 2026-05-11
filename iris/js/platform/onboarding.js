// Provider onboarding option synchronization.
window.IRIS = window.IRIS || {};

function initProviderTypes() {
  const select = document.getElementById('providerType');
  select.innerHTML = providerTypes.map((type) =>
    `<option value="${escapeHtml(type)}" ${type === state.provider.providerType ? 'selected' : ''}>${escapeHtml(type)}</option>`
  ).join('');
  document.querySelectorAll('[name="providerTypeChoice"]').forEach((input) => {
    input.checked = input.value === state.provider.providerType;
  });
}
