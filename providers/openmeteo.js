const { calculateHeatIndex, calculateWindChill, getWeatherIcon, getCardinalDirection, getUVDescription } = require('../utils')
const axios = require('axios');
const { find } = require('geo-tz')
const moment = require('moment-timezone');

var weatherProvider = "Open-Meteo" // updated provider name

var json;

function setJson(JSON) {
    json = JSON;
}

module.exports = {
    getJSON: async function (latitude, longitude, units, language) {
      return await getJson(latitude, longitude, units, language);
    },
}

async function getJson(latitude, longitude, units, language) {
    // Set temperature and windspeed units (default metric)
    let temperature_unit = (units === 'e') ? 'fahrenheit' : 'celsius';
    let windspeed_unit = (units === 'e') ? 'mph' : 'kmh';

    // Build Open-Meteo API URL
    const url = "https://api.open-meteo.com/v1/forecast";
    // Request current weather and daily forecast data.
    // Daily fields: maximum/minimum temperature, sunrise, sunset, weathercode and precip probability.
    const query = `?latitude=${latitude}&longitude=${longitude}&current_weather=true&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weathercode,precipitation_probability_max&timezone=auto&temperature_unit=${temperature_unit}&windspeed_unit=${windspeed_unit}`;

    await axios.get(url + query)
    .then((response) => {
        // Map response to a structure similar to PirateWeather.
        const weather = response.data;
        // For current conditions, map Open-Meteo current_weather.
        // Note: Open-Meteo does not provide humidity or pressure. We use default values.
        weather.currently = {
            temperature: weather.current_weather.temperature,
            windSpeed: weather.current_weather.windspeed,
            windBearing: weather.current_weather.winddirection,
            time: moment(weather.current_weather.time).unix(),
            summary: "Current conditions",
            humidity: 50, // default, not provided by API
            dewPoint: 10, // default placeholder
            precipIntensity: 0,
            uvIndex: 0,
            pressure: 1013 // default sea level pressure
        }
        // For daily, build an array of objects similar to PirateWeather daily data.
        weather.daily.data = [];
        const len = weather.daily.time.length;
        for (let i = 0; i < len; i++) {
            weather.daily.data.push({
                time: moment(weather.daily.time[i]).unix(),
                temperatureHigh: weather.daily.temperature_2m_max[i],
                temperatureLow: weather.daily.temperature_2m_min[i],
                sunriseTime: moment(weather.daily.sunrise[i]).unix(),
                sunsetTime: moment(weather.daily.sunset[i]).unix(),
                weathercode: weather.daily.weathercode[i],
                precipProbability: weather.daily.precipitation_probability_max[i] / 100, // convert percentage to fraction
                // defaults for values not provided
                humidity: 50,
                windSpeed: weather.current_weather.windspeed,
                windBearing: weather.current_weather.winddirection,
                precipAccumulation: 0
            });
        }
        var conditions = generateConditions(latitude, longitude, units, language, weather);
        var forecast = generateForecast(latitude, longitude, units, language, weather);

        setJson({
            "conditions": {
                "data": conditions,
                "errors": false
            },
            "fcstdaily7": {
                "data": forecast,
                "errors": false
            },
            "metadata": {
                "transaction_id": Math.floor(Date.now() / 1000).toString(),
                "version": 2
            }
        });
    })
    .catch((error) => {
        console.log(error);
        console.log("got an error");
        throw error;
    });

    console.log(json)
    return json;
}

function generateConditions(latitude, longitude, units, language, weather) {
    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const localdate = new Date();
    const weatherToday = weather.daily.data[0];

    var sunriseTime = weatherToday.sunriseTime;
    var sunsetTime = weatherToday.sunsetTime;
    var currentTime = weather.currently.time;

    var isDay = currentTime >= sunriseTime && currentTime < sunsetTime;
    var dayInd = isDay ? "D" : "N";

    var weathercase;
    switch (units) {
        case 'm':
            weathercase = "metric";
            break;
        case 'h':
            weathercase = "uk_hybrid";
            break;
        case 'e':
            weathercase = "imperial";
            break;
        default:
            weathercase = "metric";
            break;
    }

    var weathercaseContent = {
        "altimeter": weather.currently.pressure,
        "dewpt": Math.round(weather.currently.dewPoint),
        "feels_like": Math.round(weather.currently.temperature), // fallback to actual temp
        "gust": Math.round(weather.currently.windSpeed), // no gust data available
        "hi": Math.round(calculateHeatIndex(weather.currently.temperature, weather.currently.humidity)),
        "precip_1hour": weather.currently.precipIntensity,
        "precip_24hour": 0, // not provided
        "precip_6hour": 0, // not provided
        "rh": weather.currently.humidity,
        "temp": Math.round(weather.currently.temperature),
        "temp_max_24hour": Math.round(weatherToday.temperatureHigh),
        "temp_min_24hour": Math.round(weatherToday.temperatureLow),
        "vis": 10, // default visibility
        "wc": Math.round(calculateWindChill(weather.currently.temperature, weather.currently.windSpeed)),
        "wspd": Math.round(weather.currently.windSpeed)
    };

    var conditions = {
        "metadata": {
            "expire_time_gmt": weather.currently.time + 600,
            "language": language,
            "latitude": +latitude,
            "longitude": +longitude,
            "status_code": 200,
            "transaction_id": "lol!",
            "units": units,
            "version": "1"
        },
        "observation": {
            "class": "observation",
            "clds": "Partly Cloudy", // placeholder summary text
            "day_ind": dayInd,
            "dow": daysOfWeek[localdate.getDay()],
            "expire_time_gmt": weather.currently.time + 600,
            "icon_code": getWeatherIcon(weather.currently.weathercode || weather.daily.data[0].weathercode),
            "icon_extd": getWeatherIcon(weather.currently.weathercode || weather.daily.data[0].weathercode) * 100,
            [weathercase]: weathercaseContent,
            "obs_time": weather.currently.time,
            "phrase_12char": weathercodeToCondition(weather.currently.weathercode || weather.daily.data[0].weathercode),
            "phrase_22char": weathercodeToCondition(weather.currently.weathercode || weather.daily.data[0].weathercode),
            "phrase_32char": weathercodeToCondition(weather.currently.weathercode || weather.daily.data[0].weathercode),
            "uv_desc": getUVDescription(Math.round(weather.currently.uvIndex)),
            "uv_index": Math.round(weather.currently.uvIndex),
            "wdir": weather.currently.windBearing,
            "wdir_cardinal": getCardinalDirection(weather.currently.windBearing)
        }
    }

    return conditions;
}

function generateForecast(latitude, longitude, units, language, weather) {
    var forecasts = [];
    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    // Use geo-tz to get local timezone
    var timeZone = find(latitude, longitude)[0];

    // Helper: format date in ISO local string without colon in offset.
    function formatDate(date, timeZone) {
        const formattedDate = moment(date).tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ');
        return formattedDate.replace(/(\d{2}):(\d{2})$/, '$1$2');
    }

    weather.daily.data.forEach(day => {
        var valid = new Date(day.time * 1000);
        // Calculate local sunrise and sunset times.
        var local_sunrise = formatDate(new Date(day.sunriseTime * 1000), timeZone);
        var local_sunset = formatDate(new Date(day.sunsetTime * 1000), timeZone);
        // Use valid date as fcst_valid_local.
        var valid_local = formatDate(valid, timeZone);
        var expirationTime = day.time + 25200 + 86400;

        var weatherunit = (units === 'e') ? "F" : "C";

        var daypart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()],
            "clds": 50, // default cloud cover as percentage
            "day_ind": "D",
            "daypart_name": daysOfWeek[valid.getDay()],
            "fcst_valid": day.sunriseTime * 1000,
            "fcst_valid_local": local_sunrise,
            "golf_category": "boring sports",
            "hi": Math.round(calculateHeatIndex(day.temperatureHigh, day.humidity)),
            "icon_code": getWeatherIcon(day.weathercode, true),
            "icon_extd": getWeatherIcon(day.weathercode, true) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()],
            "narrative": `${weathercodeToCondition(day.weathercode)}. High of ${day.temperatureHigh}${weatherunit}. Winds ${getCardinalDirection(day.windBearing)} at ${day.windSpeed}. Powered by ${weatherProvider}`,
            "phrase_12char": weathercodeToCondition(day.weathercode),
            "phrase_22char": weathercodeToCondition(day.weathercode),
            "phrase_32char": weathercodeToCondition(day.weathercode),
            "pop": Math.round(day.precipProbability * 100),
            "precip_type": "rain",
            "qpf": 0,
            "qualifier": "Cool.",
            "qualifier_code": "Q5053",
            "rh": day.humidity,
            "shortcast": "Day forecast",
            "snow_qpf": 0,
            "snow_range": "",
            "temp": Math.round(day.temperatureHigh),
            "temp_phrase": "High " + day.temperatureHigh + weatherunit,
            "thunder_enum": 0,
            "thunder_enum_phrase": "No thunder",
            "uv_desc": getUVDescription(Math.round(day.uvIndex || 0)),
            "uv_index": Math.round(day.uvIndex || 0),
            "uv_index_raw": Math.round(day.uvIndex || 0),
            "wc": Math.round(calculateWindChill(day.temperatureHigh, day.windSpeed)),
            "wdir": Math.round(day.windBearing || 0),
            "wdir_cardinal": getCardinalDirection(day.windBearing || 0),
            "wind_phrase": "Winds " + getCardinalDirection(day.windBearing || 0) + " at " + day.windSpeed,
            "wspd": Math.round(day.windSpeed)
        }

        var nightpart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "clds": 50,
            "day_ind": "N",
            "daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "fcst_valid": day.sunsetTime * 1000,
            "fcst_valid_local": local_sunset,
            "golf_category": "boring sports",
            "hi": Math.round(calculateHeatIndex(day.temperatureLow, day.humidity)),
            "icon_code": getWeatherIcon(day.weathercode, false),
            "icon_extd": getWeatherIcon(day.weathercode, false) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "narrative": `${weathercodeToCondition(day.weathercode)}. Low of ${day.temperatureLow}${weatherunit}. Winds ${getCardinalDirection(day.windBearing)} at ${day.windSpeed}. Powered by ${weatherProvider}`,
            "phrase_12char": weathercodeToCondition(day.weathercode),
            "phrase_22char": weathercodeToCondition(day.weathercode),
            "phrase_32char": weathercodeToCondition(day.weathercode),
            "pop": Math.round(day.precipProbability * 100),
            "precip_type": "rain",
            "qpf": 0,
            "qualifier": "Cool.",
            "qualifier_code": "Q5053",
            "rh": day.humidity,
            "shortcast": "Night forecast",
            "snow_qpf": 0,
            "snow_range": "",
            "temp": Math.round(day.temperatureLow),
            "temp_phrase": "Low " + day.temperatureLow + weatherunit,
            "thunder_enum": 0,
            "thunder_enum_phrase": "No thunder",
            "uv_desc": "Low",
            "uv_index": 0,
            "uv_index_raw": 0,
            "wc": Math.round(calculateWindChill(day.temperatureLow, day.windSpeed)),
            "wdir": Math.round(day.windBearing || 0),
            "wdir_cardinal": getCardinalDirection(day.windBearing || 0),
            "wind_phrase": "Winds " + getCardinalDirection(day.windBearing || 0) + " at " + day.windSpeed,
            "wspd": Math.round(day.windSpeed)
        }

        forecasts.push({
            'class': 'fod_long_range_daily',
            'day': daypart,
            'dow': daysOfWeek[valid.getDay()],
            'expire_time_gmt': expirationTime,
            'fcst_valid': day.time + 25200,
            'fcst_valid_local': valid_local,
            'max_temp': Math.round(day.temperatureHigh),
            'min_temp': Math.round(day.temperatureLow),
            'night': nightpart,
            'qpf': day.precipProbability * 100,
            'snow_qpf': 0,
            'sunrise': local_sunrise,
            'sunset': local_sunset,
        });
    });
    return { forecasts: forecasts };
}

function weathercodeToCondition(weathercode) {
    switch (weathercode) {
        case 0:
            return "Clear sky";
        case 1:
            return "Mainly clear";
        case 2:
            return "Partly cloudy";
        case 3:
            return "Overcast";
        case 45:
            return "Fog";
        case 48:
            return "Depositing rime fog";
        case 51:
            return "Light drizzle";
        case 53:
            return "Moderate drizzle";
        case 55:
            return "Dense drizzle";
        case 56:
            return "Light freezing drizzle";
        case 57:
            return "Dense freezing drizzle";
        case 61:
            return "Slight rain";
        case 63:
            return "Moderate rain";
        case 65:
            return "Heavy rain";
        case 66:
            return "Light freezing rain";
        case 67:
            return "Heavy freezing rain";
        case 71:
            return "Slight snow fall";
        case 73:
            return "Moderate snow fall";
        case 75:
            return "Heavy snow fall";
        case 77:
            return "Snow grains";
        case 80:
            return "Slight rain showers";
        case 81:
            return "Moderate rain showers";
        case 82:
            return "Violent rain showers";
        case 85:
            return "Slight snow showers";
        case 86:
            return "Heavy snow showers";
        case 95:
            return "Thunderstorm";
        case 96:
            return "Thunderstorm with slight hail";
        case 99:
            return "Thunderstorm with heavy hail";
        default:
            return "Unknown weather condition";
    }
}