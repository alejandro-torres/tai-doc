// Estilos de la página. La elección se recuerda en el navegador.
const themeStorageKey = 'temario-theme';
const defaultTheme = 'original';
const themes = [defaultTheme, 'carmesi', 'neon'];

function getSavedTheme()
{
    try { return localStorage.getItem(themeStorageKey); }
    catch (error) { return null; }
}

function getTheme()
{
    return document.documentElement.getAttribute('data-theme') || defaultTheme;
}

function setTheme(theme)
{
    if(theme === defaultTheme || !themes.includes(theme))
    {
        document.documentElement.removeAttribute('data-theme');
    }
    else
    {
        document.documentElement.setAttribute('data-theme', theme);
    }

    updateThemeMenu();
}

function chooseTheme(theme)
{
    setTheme(theme);

    try { localStorage.setItem(themeStorageKey, getTheme()); }
    catch (error) { /* sin almacenamiento, el estilo dura hasta recargar */ }
}

function updateThemeMenu()
{
    document.querySelectorAll('[data-theme-option]').forEach(option =>
    {
        const isActive = option.dataset.themeOption === getTheme();

        option.classList.toggle('active', isActive);
        option.setAttribute('aria-current', isActive);
    });
}

setTheme(getSavedTheme());
