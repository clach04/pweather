function calculateHeatIndex(temperature, humidity) {
    let ntemperature = temperature;

    // Convert temperature to Fahrenheit if it's in Celsius
    if (temperature < 40) {
        ntemperature = (temperature * 9/5) + 32;
    }

    const T = ntemperature;
    const R = humidity;

    let heatIndex = -42.379 + 2.04901523 * T + 10.14333127 * R
        - 0.22475541 * T * R - 0.00683783 * T * T - 0.05481717 * R * R
        + 0.00122874 * T * T * R + 0.00085282 * T * R * R - 0.00000199 * T * T * R * R;

    // If temperature was in Celsius, convert back to Celsius
    if (temperature < 40) {
        heatIndex = (heatIndex - 32) * 5/9;
    }

    return heatIndex;
}

function calculateWindChill(temperature, windSpeed) {
    let ntemperature = temperature;
    // Convert temperature to Fahrenheit if it's in Celsius
    if (temperature < 40) {
        ntemperature = (temperature * 9/5) + 32;
    }

    const T = ntemperature;
    const V = windSpeed;

    var windChill = 35.74 + 0.6215 * T - 35.75 * Math.pow(V, 0.16) + 0.4275 * T * Math.pow(V, 0.16);

    //if temperature was in celcius, convert back to celcius
    if (temperature < 40) {
        windChill = (windChill - 32) * 5/9;
    }

    return windChill;
}

const WeatherIcon = {
    clear_day: 31,
    clear_night: 32,
    rain: 11,
    snow: 41,
    sleet: 35,
    wind: 26,
    fog: 27,
    cloudy: 28,
    partly_cloudy_day: 29,
    partly_cloudy_night: 30,
    hail: 0,
    thunderstorm: 1,
    tornado: 2
};

function getWeatherIcon(summary, isDay) {
    // If summary is a number, it's a weather code from the API
    // Otherwise, it's a string from the API
    if (typeof summary === 'number') {
        return getWeatherIconFromCode(summary, isDay);
    } else {
        return getWeatherIconFromString(summary, isDay);
    }
}

function getWeatherIconFromCode(code, isDay) {
    switch (code) {
        case 0: // Clear sky
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
        case 1: // Mainly clear
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
        case 2: // Partly cloudy
            return isDay ? WeatherIcon.partly_cloudy_day : WeatherIcon.partly_cloudy_night;
        case 3: // Overcast
            return WeatherIcon.cloudy;
        case 45: // Fog
        case 48: // Depositing rime fog
            return WeatherIcon.fog;
        case 51: // Light drizzle
        case 53: // Moderate drizzle
        case 55: // Dense drizzle
        case 56: // Light freezing drizzle
        case 57: // Dense freezing drizzle
        case 61: // Slight rain
        case 63: // Moderate rain
        case 65: // Heavy rain
        case 66: // Light freezing rain
        case 67: // Heavy freezing rain
        case 80: // Slight rain showers
        case 81: // Moderate rain showers
        case 82: // Violent rain showers
            return WeatherIcon.rain;
        case 71: // Slight snow fall
        case 73: // Moderate snow fall
        case 75: // Heavy snow fall
        case 77: // Snow grains
        case 85: // Slight snow showers
        case 86: // Heavy snow showers
            return WeatherIcon.snow;
        case 95: // Thunderstorm
            return WeatherIcon.thunderstorm;
        case 96: // Thunderstorm with slight hail
        case 99: // Thunderstorm with heavy hail
            return WeatherIcon.hail;
        default:
            return WeatherIcon.cloudy;
    }
}

function getWeatherIconFromString(summary, isDay) {
    switch (summary.toLowerCase()) {
        case 'clear':
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
        case 'rain':
            return WeatherIcon.rain;
        case 'snow':
            return WeatherIcon.snow;
        case 'sleet':
            return WeatherIcon.sleet;
        case 'wind':
            return WeatherIcon.wind;
        case 'fog':
            return WeatherIcon.fog;
        case 'cloudy':
            return WeatherIcon.cloudy;
        case 'partly cloudy':
            return isDay ? WeatherIcon.partly_cloudy_day : WeatherIcon.partly_cloudy_night;
        case 'hail':
            return WeatherIcon.hail;
        case 'thunderstorm':
            return WeatherIcon.thunderstorm;
        case 'tornado':
            return WeatherIcon.tornado;
        default:
            return WeatherIcon.cloudy;
    }
}

function getWeatherIconMetNo(symbol, isDay) {
    symbol = symbol.toLowerCase();
    switch (symbol) {
        case 'clearsky':
        case 'clearsky_day':
        case 'clearsky_night':
        case 'clearsky_polartwilight':
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
        case 'fair':
        case 'fair_day':
        case 'fair_night':
        case 'fair_polartwilight':
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
        case 'partlycloudy':
        case 'partlycloudy_day':
            return WeatherIcon.partly_cloudy_day;
        case 'partlycloudy_night':
        case 'partlycloudy_polartwilight':
            return WeatherIcon.partly_cloudy_night;
        case 'cloudy':
            return WeatherIcon.cloudy;
        
        case 'lightrainshowers':
        case 'lightrainshowers_day':
        case 'lightrainshowers_night':
        case 'lightrainshowers_polartwilight':
        case 'rainshowers':
        case 'rainshowers_day':
        case 'rainshowers_night':
        case 'rainshowers_polartwilight':
        case 'heavyrainshowers':
        case 'lightrain':
        case 'rain':
        case 'heavyrain':
            return WeatherIcon.rain;
        case 'lightrainshowersandthunder':
        case 'lightrainshowersandthunder_day':
        case 'lightrainshowersandthunder_night':
        case 'lightrainshowersandthunder_polartwilight':
        case 'rainshowersandthunder':
        case 'rainshowersandthunder_day':
        case 'rainshowersandthunder_night':
        case 'rainshowersandthunder_polartwilight':
        case 'heavyrainshowersandthunder':
        case 'heavyrainshowersandthunder_day':
        case 'heavyrainshowersandthunder_night':
        case 'heavyrainshowersandthunder_polartwilight':
        case 'lightrainandthunder':
        case 'rainandthunder':
        case 'heavyrainandthunder':
            return WeatherIcon.thunderstorm;
        
        case 'lightsleetshowers':
        case 'lightsleetshowers_day':
        case 'lightsleetshowers_night':
        case 'lightsleetshowers_polartwilight':
        case 'sleetshowers':
        case 'sleetshowers_day':
        case 'sleetshowers_night':
        case 'sleetshowers_polartwilight':
        case 'heavysleetshowers':
        case 'heavysleetshowers_day':
        case 'heavysleetshowers_night':
        case 'heavysleetshowers_polartwilight':
        case 'lightsleet':
        case 'sleet':
        case 'heavysleet':
            return WeatherIcon.sleet;
        case 'lightssleetshowersandthunder':
        case 'lightssleetshowersandthunder_day':
        case 'lightssleetshowersandthunder_night':
        case 'lightssleetshowersandthunder_polartwilight':
        case 'sleetshowersandthunder':
        case 'sleetshowersandthunder_day':
        case 'sleetshowersandthunder_night':
        case 'sleetshowersandthunder_polartwilight':
        case 'heavysleetshowersandthunder':
        case 'heavysleetshowersandthunder_day':
        case 'heavysleetshowersandthunder_night':
        case 'heavysleetshowersandthunder_polartwilight':
        case 'lightsleetandthunder':
        case 'sleetandthunder':
        case 'heavysleetandthunder':
            return WeatherIcon.thunderstorm;
        
        case 'lightsnowshowers':
        case 'lightsnowshowers_day':
        case 'lightsnowshowers_night':
        case 'lightsnowshowers_polartwilight':
        case 'snowshowers':
        case 'snowshowers_day':
        case 'snowshowers_night':
        case 'snowshowers_polartwilight':
        case 'heavysnowshowers':
        case 'heavysnowshowers_day':
        case 'heavysnowshowers_night':
        case 'heavysnowshowers_polartwilight':
        case 'lightsnow':
        case 'snow':
        case 'heavysnow':
            return WeatherIcon.snow;
        case 'lightssnowshowersandthunder':
        case 'lightssnowshowersandthunder_day':
        case 'lightssnowshowersandthunder_night':
        case 'lightssnowshowersandthunder_polartwilight':
        case 'snowshowersandthunder':
        case 'snowshowersandthunder_day':
        case 'snowshowersandthunder_night':
        case 'snowshowersandthunder_polartwilight':
        case 'heavysnowshowersandthunder':
        case 'heavysnowshowersandthunder_day':
        case 'heavysnowshowersandthunder_night':
        case 'heavysnowshowersandthunder_polartwilight':
        case 'lightsnowandthunder':
        case 'snowandthunder':
        case 'heavysnowandthunder':
            return WeatherIcon.thunderstorm;
        
        case 'fog':
            return WeatherIcon.fog;
        default:
            return isDay ? WeatherIcon.clear_day : WeatherIcon.clear_night;
    }
}

//translate wind bearing to cardinal direction
function getCardinalDirection(angle) {
    if (angle >= 0 && angle < 22.5) {
        return "N";
    } else if (angle >= 22.5 && angle < 67.5) {
        return "NE";
    } else if (angle >= 67.5 && angle < 112.5) {
        return "E";
    } else if (angle >= 112.5 && angle < 157.5) {
        return "SE";
    } else if (angle >= 157.5 && angle < 202.5) {
        return "S";
    } else if (angle >= 202.5 && angle < 247.5) {
        return "SW";
    } else if (angle >= 247.5 && angle < 292.5) {
        return "W";
    } else if (angle >= 292.5 && angle < 337.5) {
        return "NW";
    } else if (angle >= 337.5 && angle <= 360) {
        return "N";
    } else {
        return "Unknown";
    }
}

function getUVDescription(uvIndex) {
    if (uvIndex < 0) {
        return "Invalid UV Index";
    } else if (uvIndex <= 2) {
        return "Low";
    } else if (uvIndex <= 5) {
        return "Moderate";
    } else if (uvIndex <= 7) {
        return "High";
    } else if (uvIndex <= 10) {
        return "Very High";
    } else {
        return "Extreme";
    }
}

function celsiusToFahrenheit(celsius) {
    return (celsius * 9/5) + 32;
}

module.exports = {calculateHeatIndex, calculateWindChill, getWeatherIcon, getCardinalDirection, getUVDescription, celsiusToFahrenheit, getWeatherIconMetNo};