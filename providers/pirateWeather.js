const {calculateHeatIndex, calculateWindChill, getWeatherIcon, getCardinalDirection, getUVDescription} = require('../utils')
const axios = require('axios');

const { find } = require('geo-tz')
const moment = require('moment-timezone');

const apiKey = process.env.WEATHER_API_KEY;

const debug = false; //if true, will add specific strings so that I can tell if the development server is working. also logs every request
var weatherProvider = (debug) ? "PirateWeather DEV" : "PirateWeather"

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
    console.log("aaa")
    var apiUnits

    switch (units) {
        case 'm':
            apiUnits = 'ca';
            break;
        case 'h':
            apiUnits = 'uk';
            break;
        case 'e':
            apiUnits = 'us';
            break;
        default:
            apiUnits = 'ca';
            break;
    }

    await axios.get(`https://api.pirateweather.net/forecast/${apiKey}/${latitude},${longitude}?units=${apiUnits}`)
    .then((response) => {
        var weather = response.data;
        var conditions = generateConditions(latitude, longitude, units, language, weather);
        var forecast = generateForecast(latitude, longitude, units, language, weather);

        setJson({
            "conditions":{
                "data": conditions,
                "errors": false
            },
            "fcstdaily7":{
                "data": forecast,
                "errors": false
            },
            "metadata": {
                "transaction_id": Math.floor(Date.now() / 1000).toString(),
                "version": 2
            }
        })

    })
    .catch((error) => {
        //console.error(error);
        console.log("got an error")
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

    var weathercaseContent ={
            "feels_like": Math.round(weather.currently.apparentTemperature),
            "temp": Math.round(weather.currently.temperature),
            "temp_max_24hour": Math.round(weatherToday.temperatureHigh),
            "temp_min_24hour": Math.round(weatherToday.temperatureLow),
          }

    var conditions = {"metadata": {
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
        "day_ind": dayInd,
        "dow": daysOfWeek[localdate.getDay()],
        "expire_time_gmt": weather.currently.time + 600,
        "icon_code": getWeatherIcon(weather.currently.icon),
        "icon_extd": getWeatherIcon(weather.currently.icon) * 100,
        [weathercase]: weathercaseContent,
        "obs_time": weather.currently.time,
        "phrase_12char": weather.currently.summary,
        "phrase_22char": weather.currently.summary,
        "phrase_32char": weather.currently.summary,
      }
    }

    return conditions;
}

function generateForecast(latitude, longitude, units, language, weather) {
    var forecasts = [];

    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    for (const day of weather.daily.data) {
        var valid = new Date(day.time * 1000 + (25200 * 1000));
        var valid_night = new Date(day.time * 1000 + (25200 * 1000) + (43200 * 1000));
        var expirationTime = day["time"] + 25200 + 86400;
        var weatherunit

        var timeZone = find(latitude, longitude)[0];

        function formatDate(date, timeZone) {
            const formattedDate = moment(date).tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ');
            return formattedDate.replace(/(\d{2}):(\d{2})$/, '$1$2');
        }

        var valid_local = formatDate(valid, timeZone);
        var valid_night_local = formatDate(valid_night, timeZone);
        var local_sunrise = formatDate(new Date(day.sunriseTime * 1000), timeZone);
        var local_sunset = formatDate(new Date(day.sunsetTime * 1000), timeZone);

        switch (units) {
            case 'm':
                weatherunit = "C";
                break;
            case 'h':
                weatherunit = "F";
                break;
            case 'e':
                weatherunit = "F";
                break;
            default:
                weatherunit = "C";
                break;
        }

        var daypart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()],
            "day_ind": "D",
            "daypart_name": daysOfWeek[valid.getDay()],
            "fcst_valid": day.sunriseTime * 1000,
            "fcst_valid_local": local_sunrise,
            "golf_category": "boring sports",
            "icon_code": getWeatherIcon(day.icon, true),
            "icon_extd": getWeatherIcon(day.icon, true) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()],
            "narrative": `${day.summary}. High of ${day.temperatureHigh}${weatherunit}. Winds ${getCardinalDirection(day["windBearing"])} at ${day["windSpeed"]}. Powered by ${weatherProvider}`,
            "phrase_12char": day.summary,
            "phrase_22char": day.summary,
            "phrase_32char": day.summary,
            "temp": Math.round(day["temperatureHigh"]),
            "temp_phrase": "High " + day["temperatureHigh"] + weatherunit,
        }

        var nightpart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "day_ind": "N",
            "daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "fcst_valid": day.sunsetTime * 1000,
            "fcst_valid_local": local_sunset,
            "golf_category": "boring sports",
            "icon_code": getWeatherIcon(day.icon, false),
            "icon_extd": getWeatherIcon(day.icon, false) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "narrative": `${day.summary}. Low of ${day.temperatureLow}${weatherunit}. Winds ${getCardinalDirection(day["windBearing"])} at ${day["windSpeed"]}. Powered by ${weatherProvider}`,
            "phrase_12char": day.summary,
            "phrase_22char": day.summary,
            "phrase_32char": day.summary,
            "temp": Math.round(day["temperatureLow"]),
            "temp_phrase": "Low " + day["temperatureLow"] + weatherunit,
        }

        forecasts.push({
                'class': 'fod_long_range_daily',
                'day': daypart,
                'dow': daysOfWeek[valid.getDay()],
                'expire_time_gmt': expirationTime,
                'fcst_valid': day['time'] + 25200,
                'fcst_valid_local': valid_local,
                'max_temp': Math.round(day['temperatureHigh']),
                'min_temp': Math.round(day['temperatureLow']),
                'night': nightpart,
                'sunrise': local_sunrise,
                'sunset': local_sunset,
            })
    }
    return {forecasts: forecasts};
}