/********************************************************************
                                Pong

  File : misc.h
  Description : 
  License : GNU General Public License 3 or +
  Author : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>


*********************************************************************/

#ifndef _MISC_H_
#define _MISC_H_

#include <sstream>  

template<typename T>
inline std::string ToString( const T & value )
{
    
    std::ostringstream oss;
    
    oss << value;
    
    return oss.str();
}

template<typename T>
inline std::string To_String( const T & value )
{
	return ToString<T>(value);
}

#endif
