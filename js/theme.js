// Cambio entre el estilo original y el alternativo. La elección se recuerda en el navegador.
const themeStorageKey = 'temario-theme';
const alternativeTheme = 'carmesi';

function getSavedTheme()
{
    try { return localStorage.getItem(themeStorageKey); }
    catch (error) { return null; }
}

function setTheme(isAlternative)
{
    if(isAlternative)
    {
        document.documentElement.setAttribute('data-theme', alternativeTheme);
    }
    else
    {
        document.documentElement.removeAttribute('data-theme');
    }

    updateThemeButton();
}

function isAlternativeTheme()
{
    return document.documentElement.getAttribute('data-theme') === alternativeTheme;
}

function toggleTheme()
{
    setTheme(!isAlternativeTheme());

    try { localStorage.setItem(themeStorageKey, isAlternativeTheme() ? alternativeTheme : 'original'); }
    catch (error) { /* sin almacenamiento, el estilo dura hasta recargar */ }
}

function updateThemeButton()
{
    const button = document.getElementById('theme-toggle');

    if(!button) return;

    const label = isAlternativeTheme() ? 'Volver al estilo original' : 'Cambiar al estilo medianoche carmesí';

    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.querySelector('i').className = isAlternativeTheme() ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
}

setTheme(getSavedTheme() === alternativeTheme);
